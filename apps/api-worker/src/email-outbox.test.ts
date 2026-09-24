import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { MarketingCampaignRepository } from "./marketing-repository";
import { applyMigrations } from "./migrate";
import { DeterministicEmailProvider } from "./email-test-provider";
import {
  EmailConsentRepository,
  EmailOutboxRepository,
  type EmailDeliveryProvider,
} from "./email-outbox";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const normalized = sql.trimStart().toUpperCase();
    if (normalized.startsWith("SELECT") || normalized.startsWith("WITH")) {
      const rows = db.prepare(sql).all(...(args as SQLInputValue[])) as unknown as Record<
        string,
        unknown
      >[];
      return { rows, rowsAffected: rows.length };
    }
    const result = db.prepare(sql).run(...(args as SQLInputValue[]));
    return { rows: [], rowsAffected: Number(result.changes) };
  };
  const transactionExecutor: TursoExecutor = {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      return callback(transactionExecutor);
    },
  };
  return {
    execute,
    async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
      db.exec("BEGIN");
      try {
        const result = await callback(transactionExecutor);
        db.exec("COMMIT");
        return result;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

function loadMigrations() {
  const dir = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  return readdirSync(dir)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name) => ({
      version: name.split("_")[0] ?? "",
      sql: readFileSync(path.join(dir, name), "utf8"),
    }));
}

async function setup() {
  const executor = sqliteExecutor();
  await applyMigrations(executor, loadMigrations());
  await executor.execute(
    `INSERT INTO customers (
       id, type, name, email, revision, deleted_at, created_at, updated_at
     ) VALUES (?, 'persona', ?, ?, 1, NULL, ?, ?)`,
    [
      "customer-1",
      "Cliente Uno",
      "cliente@example.com",
      "2026-08-28T12:00:00.000Z",
      "2026-08-28T12:00:00.000Z",
    ],
  );
  let sequence = 0;
  const clock = {
    nowIso: () => "2026-08-28T12:00:00.000Z",
    uuid: () => `id-${++sequence}`,
  };
  const campaign = await new MarketingCampaignRepository(executor, clock).create(
    {
      name: "Campaña local",
      subject: "Prueba",
      message: "Mensaje de prueba",
      selection: "manual",
      customer_ids: ["customer-1"],
    },
    "owner",
    "request-campaign",
  );
  return { executor, clock, campaign };
}

describe("EmailConsentRepository", () => {
  it("persists explicit consent without treating an email as consent", async () => {
    const { executor, clock } = await setup();
    const repository = new EmailConsentRepository(executor, clock);

    expect(await repository.get("customer-1")).toBeUndefined();
    const consent = await repository.set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );

    expect(consent.status).toBe("subscribed");
    expect(await repository.get("customer-1")).toMatchObject({
      customer_id: "customer-1",
      status: "subscribed",
      source: "manual",
    });
  });
});

describe("EmailOutboxRepository", () => {
  async function arm(outbox: EmailOutboxRepository, campaignId: string, count = 1) {
    return outbox.armCampaign(campaignId, count, "owner", "request-arm");
  }

  it("excludes recipients without explicit consent from the queue", async () => {
    const { executor, clock, campaign } = await setup();
    const outbox = new EmailOutboxRepository(executor, clock);

    await expect(outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue")).resolves.toEqual({
      campaign_id: campaign.id,
      queued_count: 0,
      skipped_count: 1,
      skipped_customer_ids: ["customer-1"],
    });
    const rows = await executor.execute("SELECT id FROM email_outbox");
    expect(rows.rows).toHaveLength(0);
  });

  it("queues only explicitly subscribed recipients and is idempotent", async () => {
    const { executor, clock, campaign } = await setup();
    const consent = new EmailConsentRepository(executor, clock);
    await consent.set("customer-1", "subscribed", "manual", "owner", "request-consent");
    const outbox = new EmailOutboxRepository(executor, clock);

    await expect(outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue")).resolves.toEqual({
      campaign_id: campaign.id,
      queued_count: 1,
      skipped_count: 0,
      skipped_customer_ids: [],
    });
    await expect(
      outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue-again"),
    ).resolves.toEqual({
      campaign_id: campaign.id,
      queued_count: 0,
      skipped_count: 0,
      skipped_customer_ids: [],
    });
    const rows = await executor.execute("SELECT status, attempt_count FROM email_outbox");
    expect(rows.rows).toEqual([{ status: "queued", attempt_count: 0 }]);
  });

  it("resume los estados de una campaña y su actividad de entrega", async () => {
    const { executor, clock, campaign } = await setup();
    const outbox = new EmailOutboxRepository(executor, clock);

    await expect(outbox.getCampaignResults(campaign.id)).resolves.toEqual({
      campaign_id: campaign.id,
      recipient_count: 1,
      queued_count: 0,
      sending_count: 0,
      sent_count: 0,
      error_count: 0,
      retry_count: 0,
      not_queued_count: 1,
      accepted_event_count: 0,
      temporary_failure_event_count: 0,
      permanent_failure_event_count: 0,
      unknown_count: 0,
      unknown_event_count: 0,
      last_activity_at: null,
    });

    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);
    await expect(outbox.getCampaignResults(campaign.id)).resolves.toMatchObject({
      recipient_count: 1,
      queued_count: 1,
      not_queued_count: 0,
      accepted_event_count: 0,
    });

    await outbox.deliverNext(new DeterministicEmailProvider(), "owner", "request-send");
    await expect(outbox.getCampaignResults(campaign.id)).resolves.toMatchObject({
      recipient_count: 1,
      sent_count: 1,
      queued_count: 0,
      accepted_event_count: 1,
      temporary_failure_event_count: 0,
      permanent_failure_event_count: 0,
      last_activity_at: "2026-08-28T12:00:00.000Z",
    });
  });

  it("delivers with the deterministic local provider and records an expiring event", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);

    const provider = new DeterministicEmailProvider();
    const delivered = await outbox.deliverNext(provider, "owner", "request-send");

    expect(delivered).toMatchObject({
      status: "sent",
      outbox: { status: "sent", attempt_count: 1 },
    });
    expect(provider.messages).toHaveLength(1);
    const events = await executor.execute(
      "SELECT kind, provider_message_id, expires_at FROM email_delivery_events",
    );
    expect(events.rows).toEqual([
      {
        kind: "accepted",
        provider_message_id: "test:id-4",
        expires_at: "2026-11-26T12:00:00.000Z",
      },
    ]);
  });

  it("schedules temporary failures and stops after the third attempt", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);
    let calls = 0;
    const provider: EmailDeliveryProvider = {
      id: "test-failure",
      async send() {
        calls += 1;
        return { outcome: "rejected", kind: "temporary", message: "Temporal" } as const;
      },
    };

    const first = await outbox.deliverNext(provider, "owner", "request-send-1");
    expect(first).toMatchObject({ status: "retry_scheduled", outbox: { attempt_count: 1 } });
    expect(first?.outbox.next_attempt_at).toBe("2026-08-28T12:05:00.000Z");
    const afterFirst = await executor.execute(
      "SELECT status, terminal_outcome, next_attempt_at FROM email_outbox LIMIT 1",
    );
    expect(afterFirst.rows[0]).toMatchObject({
      status: "error",
      terminal_outcome: null,
      next_attempt_at: "2026-08-28T12:05:00.000Z",
    });
    await expect(outbox.getCampaignResults(campaign.id)).resolves.toMatchObject({
      error_count: 0,
      retry_count: 1,
      temporary_failure_event_count: 1,
    });
    const second = await outbox.deliverNext(
      provider,
      "owner",
      "request-send-2",
      "2026-08-28T12:05:00.000Z",
    );
    expect(second).toMatchObject({ status: "retry_scheduled", outbox: { attempt_count: 2 } });
    expect(second?.outbox.next_attempt_at).toBe("2026-08-28T12:35:00.000Z");
    const third = await outbox.deliverNext(
      provider,
      "owner",
      "request-send-3",
      "2026-08-28T12:35:00.000Z",
    );
    expect(third).toMatchObject({ status: "error", outbox: { attempt_count: 3 } });
    expect(third?.outbox.next_attempt_at).toBeNull();
    expect(calls).toBe(3);
    const afterThird = await executor.execute(
      "SELECT status, terminal_outcome, next_attempt_at FROM email_outbox LIMIT 1",
    );
    expect(afterThird.rows[0]).toMatchObject({
      status: "error",
      terminal_outcome: "error",
      next_attempt_at: null,
    });
    await expect(outbox.getCampaignResults(campaign.id)).resolves.toMatchObject({
      error_count: 1,
      retry_count: 0,
    });
  });

  it("excludes permanent failures from eligible recipients while counting scheduled retries", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await executor.execute(
      `UPDATE email_outbox
       SET status = 'error', terminal_outcome = 'error', next_attempt_at = NULL,
           attempt_count = 1, updated_at = ?`,
      ["2026-08-28T12:00:00.000Z"],
    );
    await expect(
      outbox.armCampaign(campaign.id, 0, "owner", "request-arm-permanent"),
    ).resolves.toMatchObject({
      eligible_count: 0,
      state: "armed",
    });

    await executor.execute(
      `UPDATE email_outbox
       SET next_attempt_at = ?, terminal_outcome = NULL, updated_at = ?`,
      ["2026-08-28T12:05:00.000Z", "2026-08-28T12:00:00.000Z"],
    );
    await expect(
      outbox.pauseCampaign(campaign.id, "reset", "owner", "request-pause"),
    ).resolves.toMatchObject({ state: "paused" });
    await expect(
      outbox.armCampaign(campaign.id, 1, "owner", "request-arm-retry"),
    ).resolves.toMatchObject({
      eligible_count: 1,
      state: "armed",
    });
  });

  it("purges delivery events only after their expiry timestamp", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);
    await outbox.deliverNext(new DeterministicEmailProvider(), "owner", "request-send");

    expect(await outbox.purgeExpired("2026-11-26T11:59:59.000Z")).toBe(0);
    expect(await outbox.purgeExpired("2026-11-26T12:00:00.000Z")).toBe(1);
  });

  it("requiere confirmar el conteo suscrito y mantiene el despacho pausado hasta armarlo", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");

    await expect(outbox.armCampaign(campaign.id, 0, "owner", "request-arm")).rejects.toThrow(
      "cantidad",
    );
    await expect(
      outbox.deliverNext(new DeterministicEmailProvider(), "owner", "request-send"),
    ).resolves.toBeNull();

    await expect(arm(outbox, campaign.id)).resolves.toMatchObject({
      campaign_id: campaign.id,
      state: "armed",
      eligible_count: 1,
      attempts_used: 0,
      attempt_limit: 100,
    });
    await expect(
      outbox.pauseCampaign(campaign.id, "Pausa manual", "owner", "request-pause"),
    ).resolves.toMatchObject({ state: "paused", paused_reason: "Pausa manual" });
    await expect(
      outbox.deliverNext(new DeterministicEmailProvider(), "owner", "request-send-2"),
    ).resolves.toBeNull();
  });

  it("marca una fila sending atascada como desconocida sin reintentarla", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);
    await executor.execute(
      `UPDATE email_outbox SET status = 'sending', attempt_count = 1,
       updated_at = ?, provider_id = 'gmail' WHERE campaign_id = ?`,
      ["2026-08-28T11:40:00.000Z", campaign.id],
    );

    await expect(
      outbox.recoverStuckSending("owner", "request-recover", "2026-08-28T12:00:00.000Z"),
    ).resolves.toBe(1);
    const rows = await executor.execute("SELECT id FROM email_outbox");
    const outboxId = String(rows.rows[0]?.id);
    await expect(outbox.get(outboxId)).resolves.toMatchObject({
      status: "unknown",
      next_attempt_at: null,
      last_error: "No se pudo confirmar el resultado del proveedor.",
    });
    await expect(
      outbox.deliverNext(new DeterministicEmailProvider(), "owner", "request-send"),
    ).resolves.toBeNull();
    await expect(outbox.listEvents(outboxId)).resolves.toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: "unknown_outcome" })]),
    );
  });

  it("pausa el despacho cuando Gmail devuelve un fallo de configuración", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);
    const provider: EmailDeliveryProvider = {
      id: "gmail",
      async send() {
        return {
          outcome: "rejected",
          kind: "configuration",
          message: "privado",
        } as const;
      },
    };

    await expect(outbox.deliverNext(provider, "owner", "request-send")).resolves.toMatchObject({
      status: "error",
      outbox: { last_error: "La configuración de Gmail requiere atención." },
    });
    await expect(outbox.getCampaignDispatch(campaign.id)).resolves.toMatchObject({
      state: "paused",
      paused_reason: "La configuración de Gmail requiere atención.",
    });
  });

  it("no reclama nuevas filas al alcanzar el presupuesto móvil de 24 horas", async () => {
    const { executor, clock, campaign } = await setup();
    await new EmailConsentRepository(executor, clock).set(
      "customer-1",
      "subscribed",
      "manual",
      "owner",
      "request-consent",
    );
    const outbox = new EmailOutboxRepository(executor, clock);
    await outbox.enqueueCampaign(campaign.id, "owner", "request-enqueue");
    await arm(outbox, campaign.id);
    const outboxRows = await executor.execute("SELECT id FROM email_outbox");
    const outboxId = String(outboxRows.rows[0]?.id);
    for (let index = 0; index < 100; index += 1) {
      await executor.execute(
        `INSERT INTO email_delivery_events
         (id, outbox_id, campaign_id, recipient_id, kind, provider_message_id, error, occurred_at, expires_at)
         VALUES (?, ?, ?, ?, 'accepted', NULL, NULL, ?, ?)`,
        [
          `budget-${index}`,
          outboxId,
          campaign.id,
          "customer-1",
          "2026-08-28T11:00:00.000Z",
          "2026-11-26T11:00:00.000Z",
        ],
      );
    }
    const provider = new DeterministicEmailProvider();
    await expect(outbox.deliverNext(provider, "owner", "request-send")).resolves.toBeNull();
    expect(provider.messages).toHaveLength(0);
  });
});
