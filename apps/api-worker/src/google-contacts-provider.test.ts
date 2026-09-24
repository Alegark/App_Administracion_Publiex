import { describe, expect, it, vi } from "vitest";

import {
  GOOGLE_PEOPLE_CONNECTIONS_ENDPOINT,
  GoogleContactsProvider,
} from "./google-contacts-provider";
import { GOOGLE_CONTACTS_SCOPE } from "@publiex/api-contract";

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("GoogleContactsProvider", () => {
  it("reads an allowlisted projection with fixed fields and pagination", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        connections: [
          {
            resourceName: "people/c123",
            etag: "etag-1",
            metadata: {
              sources: [{ type: "CONTACT", updateTime: "2026-09-15T00:00:00Z" }],
            },
            names: [{ displayName: "  Ana   Ficticia  ", metadata: { primary: true } }],
            phoneNumbers: [
              {
                value: "0414 123 45 67",
                canonicalForm: "+584141234567",
                metadata: { primary: true },
                type: "mobile",
              },
              { value: "+584121111111", canonicalForm: "+584121111111", metadata: {} },
            ],
            emailAddresses: [{ value: "ana@example.test", metadata: { primary: true } }],
          },
        ],
        nextPageToken: "page-2",
        nextSyncToken: "cursor-1",
      }),
    );
    const provider = new GoogleContactsProvider({}, fetchMock);
    const page = await provider.listConnections("access-token");
    expect(page).toMatchObject({ nextPageToken: "page-2", nextSyncToken: "cursor-1" });
    expect(page.connections[0]).toMatchObject({
      resourceName: "people/c123",
      names: [{ displayName: "Ana   Ficticia", primary: true }],
      emails: [{ value: "ana@example.test" }],
    });
    expect(page.connections[0]?.phones[0]).toMatchObject({
      value: "0414 123 45 67",
      canonicalForm: "+584141234567",
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url.startsWith(`${GOOGLE_PEOPLE_CONNECTIONS_ENDPOINT}?`)).toBe(true);
    const query = new URL(url).searchParams;
    expect(query.get("pageSize")).toBe("1000");
    expect(query.get("personFields")).toBe("names,phoneNumbers,emailAddresses,metadata");
    expect(query.get("requestSyncToken")).toBe("true");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer access-token");
  });

  it("keeps the same cursor parameters on subsequent pages", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ connections: [], nextSyncToken: null }));
    await new GoogleContactsProvider({}, fetchMock).listConnections("access", "cursor-1", "page-2");
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.searchParams.get("syncToken")).toBe("cursor-1");
    expect(url.searchParams.get("pageToken")).toBe("page-2");
    expect(url.searchParams.get("requestSyncToken")).toBeNull();
  });

  it.each([
    [429, "temporary"],
    [500, "temporary"],
    [401, "authorization"],
  ] as const)("classifies HTTP %s without exposing raw response", async (status, kind) => {
    const result = new GoogleContactsProvider(
      {},
      vi.fn<typeof fetch>().mockResolvedValue(response({ secret: "private" }, status)),
    ).listConnections("access");
    await expect(result).rejects.toMatchObject({ kind });
    await expect(result).rejects.not.toThrow("private");
  });

  it("recognizes EXPIRED_SYNC_TOKEN and rejects oversized responses", async () => {
    await expect(
      new GoogleContactsProvider(
        {},
        vi
          .fn<typeof fetch>()
          .mockResolvedValue(
            response({ error: { status: "EXPIRED_SYNC_TOKEN", message: "expired" } }, 400),
          ),
      ).listConnections("access", "old"),
    ).rejects.toMatchObject({ kind: "expired_sync_token" });

    const huge = new Response(
      JSON.stringify({ connections: [{ resourceName: "people/1", notes: "x".repeat(600_000) }] }),
      {
        status: 200,
        headers: { "content-type": "application/json" },
      },
    );
    await expect(
      new GoogleContactsProvider({}, vi.fn<typeof fetch>().mockResolvedValue(huge)).listConnections(
        "access",
      ),
    ).rejects.toMatchObject({ kind: "invalid_response" });
  });

  it("filters contacts by an explicitly configured commercial group", async () => {
    const provider = new GoogleContactsProvider({
      sourceGroupResourceName: "contactGroups/commercial",
    });
    const person = {
      resourceName: "people/1",
      previousResourceNames: [],
      etag: null,
      updatedAt: null,
      deleted: false,
      names: [],
      phones: [],
      emails: [],
      memberships: [{ contactGroupResourceName: "contactGroups/commercial" }],
    };
    expect(provider.isInConfiguredGroup(person)).toBe(true);
    expect(provider.isInConfiguredGroup({ ...person, memberships: [] })).toBe(false);
    expect(provider.isInConfiguredGroup({ ...person, deleted: true, memberships: [] })).toBe(true);
    expect(GOOGLE_CONTACTS_SCOPE).toContain("contacts.readonly");
  });
});
