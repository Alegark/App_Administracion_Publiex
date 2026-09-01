import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { MarketingCampaignRepository, MarketingValidationError } from "./marketing-repository";
import {
  MarketingTemplateRepository,
  MarketingTemplateValidationError,
} from "./marketing-template-repository";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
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

describe("MarketingCampaignRepository", () => {
  async function repository(failAudit = false) {
    const executor = sqliteExecutor();
    await applyMigrations(executor, loadMigrations());
    const customers = [
      ["customer-active", "Carlos", "carlos@example.com", null],
      ["customer-company", null, "ventas@empresa.test", "Empresa Test"],
      ["customer-no-email", "Sin Correo", null, null],
      ["customer-invalid-email", "Correo Malo", "not-an-email", null],
      ["customer-archived", "Archivado", "archived@example.com", null],
    ] as const;
    for (const [id, name, email, legalName] of customers) {
      await executor.execute(
        `INSERT INTO customers (
           id, type, name, legal_name, email, revision, deleted_at, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`,
        [
          id,
          legalName ? "empresa" : "persona",
          name,
          legalName,
          email,
          id === "customer-archived" ? "2026-08-20T00:00:00.000Z" : null,
          "2026-08-20T00:00:00.000Z",
          "2026-08-20T00:00:00.000Z",
        ],
      );
    }
    let uuidCounter = 0;
    const baseClock = {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => `campaign-${++uuidCounter}`,
    };
    const failingExecutor: TursoExecutor = failAudit
      ? {
          ...executor,
          async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
            return executor.transaction!(async (transaction) =>
              callback({
                ...transaction,
                async execute(sql, args) {
                  if (sql.includes("INSERT INTO audit_log")) throw new Error("audit failed");
                  return transaction.execute(sql, args);
                },
              }),
            );
          },
        }
      : executor;
    return { executor, repository: new MarketingCampaignRepository(failingExecutor, baseClock) };
  }

  const allCampaign = {
    name: "  Campaña activa  ",
    subject: "  Novedades  ",
    message: "  Hola clientes  ",
    selection: "all" as const,
  };

  it("creates all campaign with only active customers with valid email", async () => {
    const { repository: repo } = await repository();
    const campaign = await repo.create(allCampaign, "owner", "req-1");

    expect(campaign.name).toBe("Campaña activa");
    expect(campaign.channel).toBe("email");
    expect(campaign.status).toBe("draft");
    expect(campaign.recipients.map((recipient) => recipient.customer_id)).toEqual([
      "customer-active",
      "customer-company",
    ]);
    expect(campaign.recipients.map((recipient) => recipient.email_snapshot)).toEqual([
      "carlos@example.com",
      "ventas@empresa.test",
    ]);
  });

  it("allows all with zero recipients and rejects empty or partial manual selection", async () => {
    const { executor, repository: repo } = await repository();
    await executor.execute("UPDATE customers SET deleted_at = '2026-08-20T00:00:00.000Z'");
    const emptyAll = await repo.create(allCampaign, "owner", "req-2");
    expect(emptyAll.recipients).toHaveLength(0);

    await expect(
      repo.create({ ...allCampaign, selection: "manual", customer_ids: [] }, "owner", "req-3"),
    ).rejects.toBeInstanceOf(MarketingValidationError);
    await expect(
      repo.create(
        {
          ...allCampaign,
          selection: "manual",
          customer_ids: ["customer-active", "customer-no-email"],
        },
        "owner",
        "req-4",
      ),
    ).rejects.toBeInstanceOf(MarketingValidationError);
  });

  it("deduplicates manual IDs only by rejecting duplicates and resolves all-or-nothing", async () => {
    const { repository: repo } = await repository();
    await expect(
      repo.create(
        {
          ...allCampaign,
          selection: "manual",
          customer_ids: ["customer-active", "customer-active"],
        },
        "owner",
        "req-5",
      ),
    ).rejects.toBeInstanceOf(MarketingValidationError);
    await expect(
      repo.create(
        { ...allCampaign, selection: "manual", customer_ids: ["customer-active", "missing"] },
        "owner",
        "req-6",
      ),
    ).rejects.toBeInstanceOf(MarketingValidationError);
    expect(await repo.list()).toHaveLength(0);
  });

  it("keeps snapshots stable until an explicit campaign update", async () => {
    const { executor, repository: repo } = await repository();
    const created = await repo.create(
      { ...allCampaign, selection: "manual", customer_ids: ["customer-active"] },
      "owner",
      "req-7",
    );
    await executor.execute("UPDATE customers SET name = ?, email = ? WHERE id = ?", [
      "Nuevo",
      "new@example.com",
      "customer-active",
    ]);
    expect((await repo.get(created.id)).recipients[0]?.name_snapshot).toBe("Carlos");
    const updated = await repo.update(created.id, { message: "Actualizado" }, 1, "owner", "req-8");
    expect(updated.recipients[0]?.name_snapshot).toBe("Nuevo");
    expect(updated.recipients[0]?.email_snapshot).toBe("new@example.com");
  });

  it("updates campaign and recipients atomically with optimistic revision", async () => {
    const { repository: repo } = await repository();
    const created = await repo.create(allCampaign, "owner", "req-9");
    const updated = await repo.update(
      created.id,
      { selection: "manual", customer_ids: ["customer-active"], subject: "Manual" },
      1,
      "owner",
      "req-10",
    );
    expect(updated.revision).toBe(2);
    expect(updated.recipients.map((recipient) => recipient.customer_id)).toEqual([
      "customer-active",
    ]);
    await expect(
      repo.update(created.id, { subject: "Obsoleto" }, 1, "owner", "req-11"),
    ).rejects.toThrow("modificado");
  });

  it("persiste un segmento y congela sus destinatarios válidos", async () => {
    const { repository: repo } = await repository();
    const filter = {
      segment: "inactive_6m" as const,
      inactive_days: null,
      min_spend_minor: 0,
      min_orders: 0,
    };
    const created = await repo.create(
      { ...allCampaign, selection: "segment", audience_filter: filter },
      "owner",
      "req-segment-1",
    );

    expect(created.selection).toBe("segment");
    expect(created.audience_filter).toEqual(filter);
    expect(created.recipients.map((recipient) => recipient.customer_id)).toEqual([
      "customer-active",
      "customer-company",
    ]);

    const updated = await repo.update(
      created.id,
      {
        selection: "segment",
        audience_filter: {
          segment: "inactive_custom",
          inactive_days: 90,
          min_spend_minor: 0,
          min_orders: 0,
        },
      },
      1,
      "owner",
      "req-segment-2",
    );
    expect(updated.revision).toBe(2);
    expect(updated.selection).toBe("segment");
    expect(updated.audience_filter).toMatchObject({
      segment: "inactive_custom",
      inactive_days: 90,
    });
    expect((await repo.list())[0]).toMatchObject({ selection: "segment" });
  });

  it("returns summaries without recipient PII and get returns full recipients", async () => {
    const { repository: repo } = await repository();
    const created = await repo.create(allCampaign, "owner", "req-12");
    const summaries = await repo.list();
    expect(summaries[0]).toMatchObject({ id: created.id, recipient_count: 2 });
    expect(summaries[0]).not.toHaveProperty("recipients");
    expect(await repo.get(created.id)).toHaveProperty("recipients");
    await expect(repo.get("missing-campaign")).rejects.toThrow("no existe");
  });

  it("enforces campaign and recipient constraints", async () => {
    const { executor, repository: repo } = await repository();
    await expect(
      executor.execute(
        `INSERT INTO marketing_campaigns (
           id, name, subject, message, channel, status, selection, revision,
           created_by, updated_by, created_at, updated_at
         ) VALUES ('invalid-channel', 'Nombre', 'Asunto', 'Mensaje', 'sms', 'draft', 'all', 1, 'owner', 'owner', ?, ?)`,
        ["2026-08-20T00:00:00.000Z", "2026-08-20T00:00:00.000Z"],
      ),
    ).rejects.toThrow();
    const created = await repo.create(allCampaign, "owner", "req-constraints");
    const recipient = (await repo.get(created.id)).recipients[0];
    await expect(
      executor.execute(
        `INSERT INTO campaign_recipients (
           campaign_id, customer_id, name_snapshot, email_snapshot, status, error
         ) VALUES (?, ?, ?, ?, 'draft', NULL)`,
        [created.id, recipient?.customer_id, recipient?.name_snapshot, recipient?.email_snapshot],
      ),
    ).rejects.toThrow();
  });

  it("rolls back create and update when audit fails", async () => {
    const failedCreate = await repository(true);
    await expect(failedCreate.repository.create(allCampaign, "owner", "req-13")).rejects.toThrow(
      "audit failed",
    );
    expect(await failedCreate.repository.list()).toHaveLength(0);

    const normal = await repository();
    const created = await normal.repository.create(allCampaign, "owner", "req-14");
    const failingExecutor: TursoExecutor = {
      ...normal.executor,
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return normal.executor.transaction!(async (transaction) =>
          callback({
            ...transaction,
            async execute(sql, args) {
              if (sql.includes("INSERT INTO audit_log")) throw new Error("audit failed");
              return transaction.execute(sql, args);
            },
          }),
        );
      },
    };
    const failedUpdate = new MarketingCampaignRepository(failingExecutor, {
      nowIso: () => "2026-08-20T00:00:00.000Z",
      uuid: () => "failed-update-audit",
    });
    await expect(
      failedUpdate.update(created.id, { subject: "No guardar" }, 1, "owner", "req-15"),
    ).rejects.toThrow("audit failed");
    expect((await normal.repository.get(created.id)).subject).toBe("Novedades");
  });

  it("creates, edits, lists and archives email templates with optimistic revision", async () => {
    const { executor } = await repository();
    let counter = 0;
    const repo = new MarketingTemplateRepository(executor, {
      nowIso: () => "2026-08-28T12:00:00.000Z",
      uuid: () => `template-${++counter}`,
    });
    const created = await repo.create(
      {
        name: "  Reactivación  ",
        subject_template: "Hola {{nombre}}",
        body_template: "Primera línea\nSegunda línea",
      },
      "owner",
      "template-create",
    );
    expect(created).toMatchObject({
      id: "template-1",
      name: "Reactivación",
      is_active: true,
      revision: 1,
      archived_at: null,
    });
    expect((await repo.list()).map((item) => item.id)).toEqual(["template-1"]);

    const updated = await repo.update(
      created.id,
      { body_template: "Actualizado", is_active: false },
      1,
      "owner",
      "template-update",
    );
    expect(updated).toMatchObject({ body_template: "Actualizado", is_active: false, revision: 2 });
    await expect(
      repo.update(created.id, { name: "Obsoleto" }, 1, "owner", "template-stale"),
    ).rejects.toThrow("modificado");

    const archived = await repo.archive(created.id, 2, "owner", "template-archive");
    expect(archived).toMatchObject({ is_active: false, revision: 3 });
    expect(archived.archived_at).toBe("2026-08-28T12:00:00.000Z");
    expect(await repo.list()).toEqual([]);
    await expect(repo.get(created.id)).rejects.toThrow("no existe");
  });

  it("rechaza plantillas inválidas y revierte si falla la auditoría", async () => {
    const invalid = await repository();
    const repo = new MarketingTemplateRepository(invalid.executor);
    await expect(
      repo.create(
        { name: "", subject_template: "Asunto", body_template: "Mensaje" },
        "owner",
        "template-invalid",
      ),
    ).rejects.toBeInstanceOf(MarketingTemplateValidationError);

    const normal = await repository();
    const failingExecutor: TursoExecutor = {
      ...normal.executor,
      async transaction<T>(callback: (executor: TursoExecutor) => Promise<T>) {
        return normal.executor.transaction!(async (transaction) =>
          callback({
            ...transaction,
            async execute(sql, args) {
              if (sql.includes("INSERT INTO audit_log")) throw new Error("audit failed");
              return transaction.execute(sql, args);
            },
          }),
        );
      },
    };
    const failingRepo = new MarketingTemplateRepository(failingExecutor, {
      nowIso: () => "2026-08-28T12:00:00.000Z",
      uuid: () => "template-failed",
    });
    await expect(
      failingRepo.create(
        { name: "Plantilla", subject_template: "Asunto", body_template: "Mensaje" },
        "owner",
        "template-audit",
      ),
    ).rejects.toThrow("audit failed");
    expect(await failingRepo.list()).toEqual([]);
  });
});
