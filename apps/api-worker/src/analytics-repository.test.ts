import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { describe, expect, it } from "vitest";

import type { CreateCatalogAnalyticsEventRequest } from "@publiex/api-contract";
import { applyMigrations, type Migration } from "./migrate";
import { AnalyticsRepository, resolveTrustedAnalyticsAmount } from "./analytics-repository";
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
  const transactionExecutor: TursoExecutor = { execute };
  return { execute, transaction: async (callback) => callback(transactionExecutor) };
}

function migration(): Migration {
  return {
    version: "0029",
    sql: `
      CREATE TABLE analytics_events (
        id TEXT PRIMARY KEY NOT NULL,
        occurred_at TEXT NOT NULL,
        event_type TEXT NOT NULL CHECK (event_type IN ('product_view', 'add_to_cart', 'whatsapp_checkout')),
        product_slug TEXT NULL,
        product_name TEXT NULL,
        category_name TEXT NULL,
        source TEXT NULL,
        variant_name TEXT NULL,
        quantity INTEGER NULL,
        item_count INTEGER NULL,
        amount_usd_minor INTEGER NOT NULL
      );
    `,
  };
}

const clock = {
  nowIso: () => "2026-09-04T12:00:00.000Z",
  uuid: () => "generated-id",
};

const habladorProduct = {
  base_price_minor_usd: 1000,
  variants: [
    {
      id: "v1",
      name: "Grande",
      price_minor_usd: 1500,
      measurements_text: null,
      acrylic_thickness_mm: null,
      acrylic_color: null,
    },
  ],
  quantity_discounts: [],
};

describe("AnalyticsRepository", () => {
  it("registra eventos confirmados y agrega días, productos y fuentes", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, [migration()]);
    const repository = new AnalyticsRepository(executor, clock);
    const add: CreateCatalogAnalyticsEventRequest = {
      event_id: "event-add-1",
      event_type: "add_to_cart",
      source: "catalog",
      variant_name: "Grande",
      quantity: 2,
      amount_usd_minor: 999_999,
    };

    await repository.recordEvent(
      add,
      {
        product_slug: "hablador",
        product_name: "Hablador",
        category_name: "Carteleras",
      },
      habladorProduct,
    );
    await repository.recordEvent(
      add,
      {
        product_slug: "hablador",
        product_name: "Hablador",
        category_name: "Carteleras",
      },
      habladorProduct,
    );
    await repository.recordEvent({
      event_id: "event-wa-1",
      event_type: "whatsapp_checkout",
      source: "catalog",
      item_count: 2,
      amount_usd_minor: 3000,
    });

    const response = await repository.get({ days: 7 });
    expect(response.range).toEqual({ from: "2026-08-29", to: "2026-09-04", days: 7 });
    expect(response.traffic).toEqual({
      visitors: null,
      pageviews: null,
      daily: [],
      status: "not_configured",
    });
    expect(response.commerce).toMatchObject({
      add_to_cart_events: 1,
      units_added: 2,
      whatsapp_intents: 1,
      potential_value_usd_minor: 3000,
    });
    expect(response.commerce.daily).toHaveLength(7);
    expect(response.commerce.daily.at(-1)).toMatchObject({
      date: "2026-09-04",
      add_to_cart: 1,
      whatsapp_checkout: 1,
      amount_usd_minor: 3000,
    });
    const stored = await executor.execute(
      "SELECT amount_usd_minor FROM analytics_events WHERE event_type = 'add_to_cart'",
    );
    expect(stored.rows[0]?.amount_usd_minor).toBe(3000);
    expect(response.commerce.top_products).toEqual([
      { product_slug: "hablador", product_name: "Hablador", add_to_cart: 1, units_added: 2 },
    ]);
    expect(response.commerce.sources).toEqual([
      { source: "catalog", add_to_cart: 1, whatsapp_checkout: 1 },
    ]);
  });

  it("no permite registrar un alta sin snapshot de producto", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, [migration()]);
    const repository = new AnalyticsRepository(executor, clock);
    await expect(
      repository.recordEvent({
        event_id: "event-add-2",
        event_type: "add_to_cart",
        product_slug: "faltante",
        quantity: 1,
        amount_usd_minor: 100,
      }),
    ).rejects.toThrow("producto de la métrica");
  });

  it("registra vistas de producto con snapshot y las separa de los carritos", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, [migration()]);
    const repository = new AnalyticsRepository(executor, clock);

    await repository.recordEvent(
      {
        event_id: "event-view-1",
        event_type: "product_view",
        product_slug: "hablador",
        source: "product_detail",
        amount_usd_minor: 999,
      },
      {
        product_slug: "hablador",
        product_name: "Hablador",
        category_name: "Carteleras",
      },
    );

    const response = await repository.get({ days: 7 });
    expect(response.commerce).toMatchObject({ product_view_events: 1, add_to_cart_events: 0 });
    expect(response.commerce.daily.at(-1)).toMatchObject({ product_view: 1, add_to_cart: 0 });
    const stored = await executor.execute(
      "SELECT amount_usd_minor FROM analytics_events WHERE event_type = 'product_view'",
    );
    expect(stored.rows[0]?.amount_usd_minor).toBe(0);
    expect(response.commerce.top_products).toEqual([
      {
        product_slug: "hablador",
        product_name: "Hablador",
        product_views: 1,
        add_to_cart: 0,
        units_added: 0,
      },
    ]);
    expect(response.commerce.sources).toEqual([
      { source: "product_detail", product_view: 1, add_to_cart: 0, whatsapp_checkout: 0 },
    ]);
  });

  it("no permite registrar una vista sin snapshot de producto", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, [migration()]);
    const repository = new AnalyticsRepository(executor, clock);

    await expect(
      repository.recordEvent({
        event_id: "event-view-2",
        event_type: "product_view",
        product_slug: "faltante",
        amount_usd_minor: 0,
      }),
    ).rejects.toThrow("producto de la métrica");
  });

  it("mantiene la serie técnica separada de los agregados comerciales", async () => {
    const executor = sqliteExecutor();
    await applyMigrations(executor, [migration()]);
    const repository = new AnalyticsRepository(executor, clock);

    const response = await repository.get({ days: 3 }, async (range) => ({
      status: "ok",
      visitors: 6,
      pageviews: 12,
      daily: [
        { date: range.from, visitors: 2, pageviews: 3 },
        { date: "2026-09-03", visitors: 0, pageviews: 0 },
        { date: range.to, visitors: 4, pageviews: 9 },
      ],
    }));

    expect(response.traffic).toEqual({
      status: "ok",
      visitors: 6,
      pageviews: 12,
      daily: [
        { date: "2026-09-02", visitors: 2, pageviews: 3 },
        { date: "2026-09-03", visitors: 0, pageviews: 0 },
        { date: "2026-09-04", visitors: 4, pageviews: 9 },
      ],
    });
    expect(response.warnings).toEqual([]);
    expect(response.commerce.daily).toHaveLength(3);
  });
});

describe("resolveTrustedAnalyticsAmount", () => {
  it("recalcula add_to_cart desde precios del catálogo e ignora el monto del cliente", () => {
    expect(
      resolveTrustedAnalyticsAmount(
        {
          event_id: "e1",
          event_type: "add_to_cart",
          product_slug: "hablador",
          quantity: 2,
          variant_name: "Grande",
          amount_usd_minor: 1,
        },
        habladorProduct,
      ),
    ).toBe(3000);
  });

  it("rechaza whatsapp_checkout con importe por encima del tope por artículo", () => {
    expect(() =>
      resolveTrustedAnalyticsAmount({
        event_id: "e2",
        event_type: "whatsapp_checkout",
        item_count: 1,
        amount_usd_minor: 10_000_001,
      }),
    ).toThrow("importe de la métrica");
  });
});
