import {
  normalizeProductKeyword,
  normalizeProductSlug,
  type CatalogBanner,
  type CatalogCategory,
  type CatalogExchangeRate,
  type CatalogProductDetail,
  type CatalogProductImage,
  type CatalogProductListQuery,
  type CatalogProductSummary,
  type CatalogProductVariant,
  type CatalogQuantityDiscount,
  micrometersToMillimeters,
} from "@publiex/api-contract";

import { TursoUnavailableError } from "./turso";
import type { SqlRow, TursoExecutor } from "./turso";

export class CatalogValidationError extends Error {
  constructor(message = "Los datos del catálogo no son válidos.") {
    super(message);
    this.name = "CatalogValidationError";
  }
}

function text(row: SqlRow, field: string): string {
  const value = row[field];
  if (value === null || value === undefined) throw new TursoUnavailableError();
  return String(value);
}

function nullableText(row: SqlRow, field: string): string | null {
  const value = row[field];
  return value === null || value === undefined ? null : String(value);
}

function integer(row: SqlRow, field: string, minimum = 0): number {
  const value = Number(row[field]);
  if (!Number.isSafeInteger(value) || value < minimum) throw new TursoUnavailableError();
  return value;
}

function nullableInteger(row: SqlRow, field: string): number | null {
  const value = row[field];
  if (value === null || value === undefined) return null;
  return integer(row, field);
}

function leadTimeBasis(row: SqlRow): CatalogProductDetail["lead_time_basis"] {
  const value = text(row, "lead_time_basis");
  if (value !== "calendar_days" && value !== "business_days" && value !== "unspecified") {
    throw new TursoUnavailableError();
  }
  return value;
}

function rowToCategory(row: SqlRow): CatalogCategory {
  return { id: text(row, "id"), name: text(row, "name"), slug: text(row, "slug") };
}

function rowToBanner(row: SqlRow): CatalogBanner {
  const position = integer(row, "position");
  return {
    id: text(row, "id"),
    title: text(row, "title"),
    subtitle: nullableText(row, "subtitle"),
    product_slug: nullableText(row, "product_slug"),
    product_name: nullableText(row, "product_name"),
    link_url: nullableText(row, "link_url"),
    position,
    image_url: null,
  };
}

function rowToSummary(row: SqlRow): CatalogProductSummary {
  return {
    id: text(row, "id"),
    category_id: text(row, "category_id"),
    category_name: text(row, "category_name"),
    category_slug: text(row, "category_slug"),
    name: text(row, "name"),
    slug: text(row, "slug"),
    base_price_minor_usd: integer(row, "base_price_minor_usd"),
    web_available_quantity: nullableInteger(row, "web_available_quantity"),
    lead_time_min_days: nullableInteger(row, "lead_time_min_days"),
    lead_time_max_days: nullableInteger(row, "lead_time_max_days"),
    lead_time_basis: leadTimeBasis(row),
    lead_time_note: nullableText(row, "lead_time_note"),
    variant_count: integer(row, "variant_count"),
    cover_image_url: null,
  };
}

function rowToVariant(row: SqlRow): CatalogProductVariant {
  const micrometers =
    row.acrylic_thickness_micrometers === null || row.acrylic_thickness_micrometers === undefined
      ? row.acrylic_thickness_mm === null || row.acrylic_thickness_mm === undefined
        ? null
        : Number(row.acrylic_thickness_mm) * 1000
      : Number(row.acrylic_thickness_micrometers);
  return {
    id: text(row, "id"),
    name: text(row, "name"),
    price_minor_usd: integer(row, "price_minor_usd"),
    measurements_text: nullableText(row, "measurements_text"),
    acrylic_thickness_mm: micrometersToMillimeters(micrometers),
    acrylic_color: nullableText(row, "acrylic_color"),
  };
}

function rowToDiscount(row: SqlRow): CatalogQuantityDiscount {
  return {
    id: text(row, "id"),
    minimum_quantity: integer(row, "minimum_quantity", 1),
    amount_off_minor_usd: integer(row, "amount_off_minor_usd"),
  };
}

function rowToImage(row: SqlRow): CatalogProductImage {
  return {
    id: text(row, "id"),
    alt_text: nullableText(row, "alt_text"),
    position: integer(row, "position"),
    is_cover: Number(row.is_cover) === 1,
    url: null,
  };
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

export class CatalogRepository {
  constructor(private readonly executor: TursoExecutor) {}

  async listCategories(): Promise<readonly CatalogCategory[]> {
    const result = await this.executor.execute(
      `SELECT id, name, slug
         FROM categories
        WHERE is_active = 1
        ORDER BY name COLLATE NOCASE ASC, id ASC`,
    );
    return result.rows.map(rowToCategory);
  }

  async listBanners(): Promise<readonly CatalogBanner[]> {
    const result = await this.executor.execute(
      `SELECT b.id, b.title, b.subtitle, p.slug AS product_slug,
              p.name AS product_name, b.link_url, b.position
         FROM banners b
         LEFT JOIN products p ON p.id = b.product_id
         LEFT JOIN categories c ON c.id = p.category_id
        WHERE b.deleted_at IS NULL
          AND b.is_active = 1
          AND (
            b.product_id IS NULL OR
            (p.is_active = 1 AND p.is_web_visible = 1 AND c.is_active = 1)
          )
        ORDER BY b.position ASC, b.id ASC
        LIMIT 50`,
    );
    return result.rows.map(rowToBanner);
  }

  async listProducts(query: CatalogProductListQuery): Promise<{
    readonly products: readonly CatalogProductSummary[];
    readonly total: number;
    readonly limit: number;
    readonly offset: number;
  }> {
    const where = ["p.is_active = 1", "p.is_web_visible = 1", "c.is_active = 1"];
    const args: unknown[] = [];
    if (query.q) {
      const pattern = `%${escapeLike(query.q.toLowerCase())}%`;
      where.push(
        `(lower(p.name) LIKE ? ESCAPE '\\' OR lower(p.slug) LIKE ? ESCAPE '\\'
          OR EXISTS (
             SELECT 1 FROM product_keywords k
              WHERE k.product_id = p.id
                AND (lower(k.value) LIKE ? ESCAPE '\\'
                  OR lower(k.normalized_value) LIKE ? ESCAPE '\\')
          ))`,
      );
      const normalized = normalizeProductKeyword(query.q);
      args.push(pattern, pattern, pattern, `%${escapeLike(normalized)}%`);
    }
    if (query.category) {
      where.push("c.slug = ?");
      args.push(query.category);
    }

    const predicate = where.join(" AND ");
    const totalResult = await this.executor.execute(
      `SELECT COUNT(*) AS total
         FROM products p
         JOIN categories c ON c.id = p.category_id
        WHERE ${predicate}`,
      args,
    );
    const result = await this.executor.execute(
      `SELECT p.id, p.category_id, c.name AS category_name, c.slug AS category_slug,
              p.name, p.slug, p.base_price_minor_usd, p.web_available_quantity,
              p.lead_time_min_days, p.lead_time_max_days, p.lead_time_basis,
              p.lead_time_note, COUNT(v.id) AS variant_count
         FROM products p
         JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active = 1
        WHERE ${predicate}
        GROUP BY p.id, p.category_id, c.name, c.slug, p.name, p.slug,
                 p.base_price_minor_usd, p.web_available_quantity,
                 p.lead_time_min_days, p.lead_time_max_days, p.lead_time_basis,
                 p.lead_time_note
        ORDER BY p.name COLLATE NOCASE ASC, p.id ASC
        LIMIT ? OFFSET ?`,
      [...args, query.limit, query.offset],
    );

    return {
      products: result.rows.map(rowToSummary),
      total: integer(totalResult.rows[0] ?? {}, "total"),
      limit: query.limit,
      offset: query.offset,
    };
  }

  async getProductBySlug(slug: string): Promise<CatalogProductDetail | undefined> {
    const normalized = normalizeProductSlug(slug);
    if (!normalized || normalized !== slug) throw new CatalogValidationError();

    const result = await this.executor.execute(
      `SELECT p.id, p.category_id, c.name AS category_name, c.slug AS category_slug,
              p.name, p.slug, p.description, p.base_price_minor_usd,
              p.web_available_quantity, p.lead_time_min_days, p.lead_time_max_days,
              p.lead_time_basis, p.lead_time_note
         FROM products p
         JOIN categories c ON c.id = p.category_id
        WHERE p.slug = ? AND p.is_active = 1 AND p.is_web_visible = 1 AND c.is_active = 1
        LIMIT 1`,
      [slug],
    );
    const row = result.rows[0];
    if (!row) return undefined;

    const [variants, discounts, images] = await Promise.all([
      this.executor.execute(
        `SELECT id, name, price_minor_usd, measurements_text,
                acrylic_thickness_mm, acrylic_thickness_micrometers, acrylic_color
           FROM product_variants
          WHERE product_id = ? AND is_active = 1
          ORDER BY sort_order ASC, id ASC`,
        [row.id],
      ),
      this.executor.execute(
        `SELECT id, minimum_quantity, amount_off_minor_usd
           FROM quantity_discounts
          WHERE product_id = ? AND is_active = 1
          ORDER BY sort_order ASC, id ASC`,
        [row.id],
      ),
      this.executor.execute(
        `SELECT mo.id, pm.alt_text, pm.sort_order AS position, pm.is_cover
           FROM product_media pm
           JOIN media_objects mo ON mo.id = pm.media_id
          WHERE pm.product_id = ? AND mo.status = 'ready' AND mo.deleted_at IS NULL
          ORDER BY pm.is_cover DESC, pm.sort_order ASC, mo.id ASC`,
        [row.id],
      ),
    ]);

    return {
      id: text(row, "id"),
      category_id: text(row, "category_id"),
      category_name: text(row, "category_name"),
      category_slug: text(row, "category_slug"),
      name: text(row, "name"),
      slug: text(row, "slug"),
      description: nullableText(row, "description"),
      base_price_minor_usd: integer(row, "base_price_minor_usd"),
      web_available_quantity: nullableInteger(row, "web_available_quantity"),
      lead_time_min_days: nullableInteger(row, "lead_time_min_days"),
      lead_time_max_days: nullableInteger(row, "lead_time_max_days"),
      lead_time_basis: leadTimeBasis(row),
      lead_time_note: nullableText(row, "lead_time_note"),
      variants: variants.rows.map(rowToVariant),
      quantity_discounts: discounts.rows.map(rowToDiscount),
      images: images.rows.map(rowToImage),
    };
  }

  async getCurrentRate(): Promise<CatalogExchangeRate | null> {
    const result = await this.executor.execute(
      `SELECT ves_minor_per_usd, effective_at
         FROM exchange_rates
        WHERE is_current = 1
        LIMIT 1`,
    );
    const row = result.rows[0];
    if (!row) return null;
    return {
      ves_minor_per_usd: integer(row, "ves_minor_per_usd", 1),
      effective_at: text(row, "effective_at"),
    };
  }
}
