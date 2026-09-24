import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

import { GOOGLE_CONTACTS_SCOPE } from "@publiex/api-contract";

import {
  encryptGoogleRefreshToken,
  type FetchLike as OAuthFetchLike,
} from "./google-contacts-oauth";
import { GoogleContactsProvider } from "./google-contacts-provider";
import { GoogleContactsRepository } from "./google-contacts-repository";
import { GoogleContactsSyncCoordinator } from "./google-contacts-sync";
import { applyMigrations } from "./migrate";
import type { TursoExecutor } from "./turso";

function sqliteExecutor(): TursoExecutor {
  const db = new DatabaseSync(":memory:");
  const execute = async (sql: string, args: readonly unknown[] = []) => {
    const upper = sql.trimStart().toUpperCase();
    if (upper.startsWith("SELECT") || upper.startsWith("WITH")) {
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

function testClock() {
  let sequence = 0;
  return {
    nowIso: () => "2026-09-15T12:00:00.000Z",
    uuid: () => `sync-${++sequence}`,
  };
}

const pageBody = {
  connections: [
    {
      resourceName: "people/c123",
      metadata: { sources: [{ type: "CONTACT", updateTime: "2026-09-15T11:00:00Z" }] },
      names: [{ displayName: "Contacto Ficticio", metadata: { primary: true } }],
      phoneNumbers: [{ value: "+584141234567", canonicalForm: "+584141234567" }],
      emailAddresses: [],
    },
  ],
  nextSyncToken: "cursor-new",
};

async function setup() {
  const executor = sqliteExecutor();
  await migrate(executor);
  const clock = testClock();
  const repository = new GoogleContactsRepository(executor, clock);
  const key = "k".repeat(32);
  const encrypted = await encryptGoogleRefreshToken("refresh-token", key, () =>
    new Uint8Array(12).fill(7),
  );
  await repository.saveConnected({
    subjectHash: "a".repeat(64),
    accountEmailMasked: null,
    encryptedRefreshToken: encrypted.ciphertext,
    tokenIv: encrypted.iv,
    tokenKeyVersion: encrypted.keyVersion,
    grantedScopes: [GOOGLE_CONTACTS_SCOPE],
    actor: "owner-1",
    requestId: "connect",
  });
  return { executor, clock, repository, key };
}

function oauthResponse(): Response {
  return new Response(
    JSON.stringify({
      access_token: "access-token",
      scope: GOOGLE_CONTACTS_SCOPE,
      expires_in: 3600,
    }),
    {
      status: 200,
      headers: { "content-type": "application/json" },
    },
  );
}

describe("GoogleContactsSyncCoordinator", () => {
  it("promotes the cursor only after the final page and creates review proposals", async () => {
    const { repository, clock, key } = await setup();
    const oauthFetch: OAuthFetchLike = vi.fn<typeof fetch>().mockResolvedValue(oauthResponse());
    const peopleFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(JSON.stringify(pageBody), { status: 200 }));
    const coordinator = new GoogleContactsSyncCoordinator(
      repository,
      new GoogleContactsProvider({}, peopleFetch),
      {
        enabled: true,
        keyMaterial: key,
        oauth: {
          clientId: "client-id",
          clientSecret: "client-secret",
          redirectUri: "https://publiex.test/auth/google-contacts/callback",
        },
        fetchImpl: oauthFetch,
        clock,
      },
    );

    const outcome = await coordinator.run("manual", "owner-1", "sync-request");
    expect(outcome.kind).toBe("completed");
    expect(outcome.run?.status).toBe("ready_for_review");
    const credentials = await repository.getConnectionCredentials();
    expect(credentials?.syncToken).toBe("cursor-new");
    expect((await repository.listProposals({ limit: 50, offset: 0 })).proposals).toHaveLength(1);
    expect(String(peopleFetch.mock.calls[0]?.[0])).toContain("requestSyncToken=true");
  });

  it("retries a full read after an expired incremental cursor", async () => {
    const { executor, repository, clock, key } = await setup();
    await executor.execute("UPDATE google_contact_connections SET sync_token = ?", ["cursor-old"]);
    const oauthFetch: OAuthFetchLike = vi.fn<typeof fetch>().mockResolvedValue(oauthResponse());
    const peopleFetch = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: { status: "EXPIRED_SYNC_TOKEN" } }), { status: 410 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(pageBody), { status: 200 }));
    const coordinator = new GoogleContactsSyncCoordinator(
      repository,
      new GoogleContactsProvider({}, peopleFetch),
      {
        enabled: true,
        keyMaterial: key,
        oauth: {
          clientId: "client-id",
          clientSecret: "client-secret",
          redirectUri: "https://publiex.test/auth/google-contacts/callback",
        },
        fetchImpl: oauthFetch,
        clock,
      },
    );
    const outcome = await coordinator.run("manual", "owner-1", "sync-request");
    expect(outcome.kind).toBe("completed");
    expect(peopleFetch).toHaveBeenCalledTimes(2);
    expect(new URL(String(peopleFetch.mock.calls[0]?.[0])).searchParams.get("syncToken")).toBe(
      "cursor-old",
    );
    expect(
      new URL(String(peopleFetch.mock.calls[1]?.[0])).searchParams.get("syncToken"),
    ).toBeNull();
  });

  it("keeps deleted tombstones when a commercial group is configured", async () => {
    const { executor, repository, clock, key } = await setup();
    const oauthFetch: OAuthFetchLike = vi.fn<typeof fetch>().mockResolvedValue(oauthResponse());
    const peopleFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          connections: [
            {
              resourceName: "people/deleted",
              metadata: {
                deleted: true,
                sources: [{ type: "CONTACT", updateTime: "2026-09-15T11:00:00Z" }],
              },
            },
            {
              resourceName: "people/outside-group",
              metadata: {
                sources: [{ type: "CONTACT", updateTime: "2026-09-15T11:00:00Z" }],
              },
              names: [{ displayName: "Fuera del grupo" }],
              phoneNumbers: [{ value: "+584121111111", canonicalForm: "+584121111111" }],
            },
          ],
          nextSyncToken: "cursor-deleted",
        }),
        { status: 200 },
      ),
    );
    const coordinator = new GoogleContactsSyncCoordinator(
      repository,
      new GoogleContactsProvider(
        { sourceGroupResourceName: "contactGroups/commercial" },
        peopleFetch,
      ),
      {
        enabled: true,
        keyMaterial: key,
        oauth: {
          clientId: "client-id",
          clientSecret: "client-secret",
          redirectUri: "https://publiex.test/auth/google-contacts/callback",
        },
        fetchImpl: oauthFetch,
        clock,
      },
    );

    const outcome = await coordinator.run("manual", "owner-1", "sync-deleted");
    expect(outcome.kind).toBe("completed");
    expect(outcome.run).toMatchObject({ contacts_seen: 2, contacts_allowed: 1 });
    const records = await executor.execute(
      "SELECT resource_name, source_deleted_at FROM google_contact_records ORDER BY resource_name",
    );
    expect(records.rows).toEqual([
      {
        resource_name: "people/deleted",
        source_deleted_at: "2026-09-15T12:00:00.000Z",
      },
    ]);
  });
});
