import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { applyMigrations } from "./migrate";
import { GoogleContactsRepository } from "./google-contacts-repository";
import type { GoogleContactPerson } from "./google-contacts-provider";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const trimmed = sql.trimStart().toUpperCase();
    if (trimmed.startsWith("SELECT") || trimmed.startsWith("WITH")) {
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

async function migrate(executor: TursoExecutor): Promise<void> {
  const directory = fileURLToPath(new URL("../turso/migrations", import.meta.url));
  const migrations = readdirSync(directory)
    .filter((name) => name.endsWith(".sql"))
    .sort()
    .map((name, index) => ({
      version: String(index + 1).padStart(4, "0"),
      sql: readFileSync(path.join(directory, name), "utf8"),
    }));
  await applyMigrations(executor, migrations);
}

const clock = {
  nowIso: () => "2026-09-15T12:00:00.000Z",
  uuid: (() => {
    let index = 0;
    return () => `id-${++index}`;
  })(),
};

const person: GoogleContactPerson = {
  resourceName: "people/c123",
  previousResourceNames: [],
  etag: "etag-1",
  updatedAt: "2026-09-15T11:00:00.000Z",
  deleted: false,
  names: [
    {
      displayName: "  Ada   Lovelace ",
      givenName: null,
      familyName: null,
      primary: true,
    },
  ],
  phones: [
    {
      value: "0414 123 45 67",
      canonicalForm: "+584141234567",
      primary: true,
      type: "mobile",
    },
  ],
  emails: [{ value: "ada@example.test", type: null, primary: true }],
  memberships: [],
};

describe("GoogleContactsRepository", () => {
  it("stages a page, creates a proposal, and only creates a customer on confirmation", async () => {
    const executor = sqliteExecutor();
    await migrate(executor);
    const repository = new GoogleContactsRepository(executor, clock);

    await repository.saveConnected({
      subjectHash: "a".repeat(64),
      accountEmailMasked: "ad••@example.test",
      encryptedRefreshToken: "ciphertext",
      tokenIv: "iv",
      tokenKeyVersion: 1,
      grantedScopes: ["https://www.googleapis.com/auth/contacts.readonly"],
      actor: "owner-1",
      requestId: "request-connect",
    });
    const lease = await repository.claimLease("owner-1", "manual", "request-sync");
    expect(lease).toBeDefined();
    const run = await repository.beginRun(lease!, "manual", "owner-1", "request-sync");
    const staged = await repository.stagePage(run, {
      connections: [person],
      nextPageToken: null,
      nextSyncToken: "cursor-1",
    });
    expect(staged).toMatchObject({ contactsSeen: 1, contactsAllowed: 1 });

    const completed = await repository.finalizeRun(run, "cursor-1", staged);
    expect(completed.status).toBe("ready_for_review");
    expect(completed.proposals_created).toBe(1);

    const proposals = await repository.listProposals({ limit: 50, offset: 0 });
    expect(proposals.proposals).toHaveLength(1);
    expect(proposals.proposals[0]?.proposed_whatsapp_available).toBe(false);
    const result = await repository.confirmProposals(
      [
        {
          proposal_id: proposals.proposals[0]!.id,
          decision: "accept",
          chosen_phone: "+584141234567",
          whatsapp_available: false,
        },
      ],
      "owner-1",
      "request-confirm",
    );
    expect(result.applied).toEqual([proposals.proposals[0]!.id]);
    const customers = await executor.execute(
      "SELECT name, phone, whatsapp_available FROM customers WHERE deleted_at IS NULL",
    );
    expect(customers.rows[0]).toMatchObject({
      name: "Ada Lovelace",
      phone: "+584141234567",
      whatsapp_available: 0,
    });
  });

  it("does not accept an arbitrary customer id for a link proposal without a candidate", async () => {
    const executor = sqliteExecutor();
    await migrate(executor);
    const repository = new GoogleContactsRepository(executor, clock);

    await repository.saveConnected({
      subjectHash: "b".repeat(64),
      accountEmailMasked: null,
      encryptedRefreshToken: "ciphertext",
      tokenIv: "iv",
      tokenKeyVersion: 1,
      grantedScopes: ["https://www.googleapis.com/auth/contacts.readonly"],
      actor: "owner-1",
      requestId: "request-connect",
    });
    const lease = await repository.claimLease("owner-1", "manual", "request-sync");
    const run = await repository.beginRun(lease!, "manual", "owner-1", "request-sync");
    const staged = await repository.stagePage(run, {
      connections: [person],
      nextPageToken: null,
      nextSyncToken: "cursor-1",
    });
    await repository.finalizeRun(run, "cursor-1", staged);

    const proposal = (await repository.listProposals({ limit: 50, offset: 0 })).proposals[0];
    expect(proposal).toBeDefined();
    await executor.execute(
      `UPDATE google_contact_proposals
       SET action = 'link_customer', classification = 'exact_phone',
           candidate_customer_id = NULL, candidate_customer_name = NULL,
           candidate_customer_revision = NULL
       WHERE id = ?`,
      [proposal!.id],
    );

    const result = await repository.confirmProposals(
      [
        {
          proposal_id: proposal!.id,
          decision: "accept",
          customer_id: "customer-arbitrary",
          customer_revision: 1,
        },
      ],
      "owner-1",
      "request-confirm",
    );
    expect(result).toEqual({
      applied: [],
      rejected: [],
      conflicts: [proposal!.id],
      superseded: [],
    });
    const pending = await executor.execute(
      "SELECT decision FROM google_contact_proposals WHERE id = ?",
      [proposal!.id],
    );
    expect(pending.rows[0]?.decision).toBe("pending");
  });

  it("resolves a changed Google resource name through any previous name and preserves the link", async () => {
    const executor = sqliteExecutor();
    await migrate(executor);
    const repository = new GoogleContactsRepository(executor, clock);

    await repository.saveConnected({
      subjectHash: "c".repeat(64),
      accountEmailMasked: null,
      encryptedRefreshToken: "ciphertext",
      tokenIv: "iv",
      tokenKeyVersion: 1,
      grantedScopes: ["https://www.googleapis.com/auth/contacts.readonly"],
      actor: "owner-1",
      requestId: "request-connect",
    });
    const firstLease = await repository.claimLease("owner-1", "manual", "request-sync-1");
    const firstRun = await repository.beginRun(firstLease!, "manual", "owner-1", "request-sync-1");
    const firstStaged = await repository.stagePage(firstRun, {
      connections: [person],
      nextPageToken: null,
      nextSyncToken: "cursor-1",
    });
    await repository.finalizeRun(firstRun, "cursor-1", firstStaged);
    const firstProposal = (await repository.listProposals({ limit: 50, offset: 0 })).proposals[0];
    await repository.confirmProposals(
      [
        {
          proposal_id: firstProposal!.id,
          decision: "accept",
          chosen_phone: "+584141234567",
          whatsapp_available: false,
        },
      ],
      "owner-1",
      "request-confirm",
    );
    const initialLink = await executor.execute(
      "SELECT contact_record_id, customer_id FROM google_contact_customer_links LIMIT 1",
    );
    const initialRecordId = initialLink.rows[0]?.contact_record_id;
    const initialCustomerId = initialLink.rows[0]?.customer_id;
    expect(initialRecordId).toBeTruthy();
    expect(initialCustomerId).toBeTruthy();

    const secondLease = await repository.claimLease("owner-1", "manual", "request-sync-2");
    const secondRun = await repository.beginRun(
      secondLease!,
      "manual",
      "owner-1",
      "request-sync-2",
    );
    const renamed = {
      ...person,
      resourceName: "people/c456",
      previousResourceNames: ["people/c123", "people/c000"],
      updatedAt: "2026-09-15T13:00:00.000Z",
    };
    const secondStaged = await repository.stagePage(secondRun, {
      connections: [renamed],
      nextPageToken: null,
      nextSyncToken: "cursor-2",
    });
    expect(secondStaged).toMatchObject({ contactsSeen: 1, contactsAllowed: 1 });
    await repository.finalizeRun(secondRun, "cursor-2", secondStaged);

    const records = await executor.execute(
      "SELECT id, resource_name, previous_resource_name FROM google_contact_records",
    );
    expect(records.rows).toHaveLength(1);
    expect(records.rows[0]).toMatchObject({
      id: initialRecordId,
      resource_name: "people/c456",
      previous_resource_name: "people/c123",
    });
    const links = await executor.execute(
      "SELECT contact_record_id, customer_id FROM google_contact_customer_links",
    );
    expect(links.rows).toEqual([
      { contact_record_id: initialRecordId, customer_id: initialCustomerId },
    ]);
  });

  it("updates a company identity in legal_name without populating name or changing type", async () => {
    const executor = sqliteExecutor();
    await migrate(executor);
    const repository = new GoogleContactsRepository(executor, clock);

    await repository.saveConnected({
      subjectHash: "d".repeat(64),
      accountEmailMasked: null,
      encryptedRefreshToken: "ciphertext",
      tokenIv: "iv",
      tokenKeyVersion: 1,
      grantedScopes: ["https://www.googleapis.com/auth/contacts.readonly"],
      actor: "owner-1",
      requestId: "request-connect",
    });
    const firstLease = await repository.claimLease("owner-1", "manual", "request-sync-1");
    const firstRun = await repository.beginRun(firstLease!, "manual", "owner-1", "request-sync-1");
    const firstStaged = await repository.stagePage(firstRun, {
      connections: [person],
      nextPageToken: null,
      nextSyncToken: "cursor-1",
    });
    await repository.finalizeRun(firstRun, "cursor-1", firstStaged);
    const firstProposal = (await repository.listProposals({ limit: 50, offset: 0 })).proposals[0];
    await repository.confirmProposals(
      [
        {
          proposal_id: firstProposal!.id,
          decision: "accept",
          customer_type: "empresa",
          normalized_name: "Empresa Inicial",
          chosen_phone: "+584141234567",
        },
      ],
      "owner-1",
      "request-confirm-1",
    );
    const created = await executor.execute(
      "SELECT id, type, name, legal_name, revision FROM customers WHERE deleted_at IS NULL",
    );
    expect(created.rows[0]).toMatchObject({
      type: "empresa",
      name: null,
      legal_name: "Empresa Inicial",
    });
    const customerId = String(created.rows[0]?.id);
    const revision = Number(created.rows[0]?.revision);

    const secondLease = await repository.claimLease("owner-1", "manual", "request-sync-2");
    const secondRun = await repository.beginRun(
      secondLease!,
      "manual",
      "owner-1",
      "request-sync-2",
    );
    const changed = {
      ...person,
      names: [
        {
          ...person.names[0]!,
          displayName: "Empresa Actualizada",
        },
      ],
      updatedAt: "2026-09-15T13:00:00.000Z",
    };
    const secondStaged = await repository.stagePage(secondRun, {
      connections: [changed],
      nextPageToken: null,
      nextSyncToken: "cursor-2",
    });
    await repository.finalizeRun(secondRun, "cursor-2", secondStaged);
    const updateProposal = (
      await repository.listProposals({ limit: 50, offset: 0 })
    ).proposals.find((candidate) => candidate.decision === "pending");
    expect(updateProposal).toMatchObject({
      action: "update_customer",
      candidate_customer_id: customerId,
    });

    const wrongType = await repository.confirmProposals(
      [
        {
          proposal_id: updateProposal!.id,
          decision: "accept",
          customer_id: customerId,
          customer_revision: revision,
          customer_type: "persona",
          normalized_name: "No debe cambiar el tipo",
          chosen_phone: "+584141234567",
        },
      ],
      "owner-1",
      "request-confirm-wrong-type",
    );
    expect(wrongType.conflicts).toEqual([updateProposal!.id]);
    const unchanged = await executor.execute(
      "SELECT type, name, legal_name FROM customers WHERE id = ?",
      [customerId],
    );
    expect(unchanged.rows[0]).toMatchObject({
      type: "empresa",
      name: null,
      legal_name: "Empresa Inicial",
    });

    const result = await repository.confirmProposals(
      [
        {
          proposal_id: updateProposal!.id,
          decision: "accept",
          customer_id: customerId,
          customer_revision: revision,
          normalized_name: "Empresa Actualizada",
          chosen_phone: "+584141234567",
        },
      ],
      "owner-1",
      "request-confirm-2",
    );
    expect(result.applied).toEqual([updateProposal!.id]);
    const updated = await executor.execute(
      "SELECT type, name, legal_name, trade_name FROM customers WHERE id = ?",
      [customerId],
    );
    expect(updated.rows[0]).toEqual({
      type: "empresa",
      name: null,
      legal_name: "Empresa Actualizada",
      trade_name: null,
    });
  });

  it("links by email when the phone does not match an existing customer", async () => {
    const executor = sqliteExecutor();
    await migrate(executor);
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, email, revision, deleted_at, created_at, updated_at
       ) VALUES (?, 'persona', ?, ?, ?, 1, NULL, ?, ?)`,
      [
        "customer-email",
        "Ada Existente",
        "+584149999999",
        "ada@example.test",
        "2026-09-15T10:00:00.000Z",
        "2026-09-15T10:00:00.000Z",
      ],
    );
    const repository = new GoogleContactsRepository(executor, clock);
    await repository.saveConnected({
      subjectHash: "d".repeat(64),
      accountEmailMasked: null,
      encryptedRefreshToken: "ciphertext",
      tokenIv: "iv",
      tokenKeyVersion: 1,
      grantedScopes: ["https://www.googleapis.com/auth/contacts.readonly"],
      actor: "owner-1",
      requestId: "request-connect",
    });
    const lease = await repository.claimLease("owner-1", "manual", "request-sync");
    const run = await repository.beginRun(lease!, "manual", "owner-1", "request-sync");
    const staged = await repository.stagePage(run, {
      connections: [person],
      nextPageToken: null,
      nextSyncToken: "cursor-email",
    });
    await repository.finalizeRun(run, "cursor-email", staged);

    const proposals = await repository.listProposals({ limit: 50, offset: 0 });
    expect(proposals.proposals[0]).toMatchObject({
      action: "link_customer",
      classification: "exact_email",
      candidate_customer_id: "customer-email",
    });
  });

  it("flags a local conflict when phone and email match different customers", async () => {
    const executor = sqliteExecutor();
    await migrate(executor);
    await executor.execute(
      `INSERT INTO customers (
         id, type, name, phone, email, revision, deleted_at, created_at, updated_at
       ) VALUES
         (?, 'persona', ?, ?, ?, 1, NULL, ?, ?),
         (?, 'persona', ?, ?, ?, 1, NULL, ?, ?)`,
      [
        "customer-phone",
        "Por Teléfono",
        "+584141234567",
        "phone@example.test",
        "2026-09-15T10:00:00.000Z",
        "2026-09-15T10:00:00.000Z",
        "customer-email",
        "Por Correo",
        "+584148888888",
        "ada@example.test",
        "2026-09-15T10:00:00.000Z",
        "2026-09-15T10:00:00.000Z",
      ],
    );
    const repository = new GoogleContactsRepository(executor, clock);
    await repository.saveConnected({
      subjectHash: "e".repeat(64),
      accountEmailMasked: null,
      encryptedRefreshToken: "ciphertext",
      tokenIv: "iv",
      tokenKeyVersion: 1,
      grantedScopes: ["https://www.googleapis.com/auth/contacts.readonly"],
      actor: "owner-1",
      requestId: "request-connect",
    });
    const lease = await repository.claimLease("owner-1", "manual", "request-sync");
    const run = await repository.beginRun(lease!, "manual", "owner-1", "request-sync");
    const staged = await repository.stagePage(run, {
      connections: [person],
      nextPageToken: null,
      nextSyncToken: "cursor-conflict",
    });
    await repository.finalizeRun(run, "cursor-conflict", staged);

    const proposals = await repository.listProposals({ limit: 50, offset: 0 });
    expect(proposals.proposals[0]).toMatchObject({
      action: "ignore",
      classification: "local_conflict",
      candidate_customer_id: "customer-phone",
    });
  });
});
