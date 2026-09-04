import { describe, expect, it, vi } from "vitest";

import { fetchCloudflareTraffic } from "./cloudflare-analytics";

const range = { from: "2026-09-01", to: "2026-09-03", days: 3 } as const;

function response(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("Cloudflare Web Analytics adapter", () => {
  it("mantiene el estado no configurado sin iniciar una petición", async () => {
    const fetchImpl = vi.fn();

    await expect(
      fetchCloudflareTraffic(range, { accountTag: "account", siteTag: "site", fetchImpl }),
    ).resolves.toEqual({ visitors: null, pageviews: null, daily: [], status: "not_configured" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("mapea visitas y páginas por día, rellena días vacíos y conserva el token fuera de la respuesta", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(
      response({
        data: {
          viewer: {
            accounts: [
              {
                rumPageloadEventsAdaptiveGroups: [
                  {
                    count: 9,
                    sum: { visits: 4 },
                    dimensions: { date: "2026-09-03" },
                  },
                  {
                    count: 3,
                    sum: { visits: 2 },
                    dimensions: { date: "2026-09-01" },
                  },
                ],
              },
            ],
          },
        },
      }),
    );

    const result = await fetchCloudflareTraffic(range, {
      accountTag: "account",
      siteTag: "site",
      hostname: "catalog.example",
      apiToken: "secret-token",
      fetchImpl,
    });

    expect(result).toEqual({
      status: "ok",
      visitors: 6,
      pageviews: 12,
      daily: [
        { date: "2026-09-01", visitors: 2, pageviews: 3 },
        { date: "2026-09-02", visitors: 0, pageviews: 0 },
        { date: "2026-09-03", visitors: 4, pageviews: 9 },
      ],
    });
    const [url, init] = fetchImpl.mock.calls[0] ?? [];
    expect(String(url)).toBe("https://api.cloudflare.com/client/v4/graphql");
    expect(init).toMatchObject({
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: "Bearer secret-token",
        "content-type": "application/json",
      },
    });
    const body = JSON.parse(String(init?.body)) as {
      query: string;
      variables: { accountTag: string; filter: Record<string, string> };
    };
    expect(body.query).toContain("rumPageloadEventsAdaptiveGroups");
    expect(body.variables).toEqual({
      accountTag: "account",
      filter: {
        siteTag: "site",
        requestHost: "catalog.example",
        datetime_geq: "2026-09-01T00:00:00.000Z",
        datetime_lt: "2026-09-04T00:00:00.000Z",
      },
    });
  });

  it("trata errores GraphQL, HTTP y timeout como fuente no disponible", async () => {
    const graphqlError = vi
      .fn<typeof fetch>()
      .mockResolvedValue(response({ errors: [{ message: "invalid site" }] }));
    await expect(
      fetchCloudflareTraffic(range, {
        accountTag: "account",
        siteTag: "site",
        apiToken: "token",
        fetchImpl: graphqlError,
      }),
    ).resolves.toMatchObject({ status: "unavailable", visitors: null, pageviews: null });

    const httpError = vi.fn<typeof fetch>().mockResolvedValue(response({}, 503));
    await expect(
      fetchCloudflareTraffic(range, {
        accountTag: "account",
        siteTag: "site",
        apiToken: "token",
        fetchImpl: httpError,
      }),
    ).resolves.toMatchObject({ status: "unavailable" });

    const timeout = vi.fn<typeof fetch>().mockImplementation(
      (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), {
            once: true,
          });
        }),
    );
    await expect(
      fetchCloudflareTraffic(range, {
        accountTag: "account",
        siteTag: "site",
        apiToken: "token",
        timeoutMs: 1,
        fetchImpl: timeout,
      }),
    ).resolves.toMatchObject({ status: "unavailable" });
  });
});
