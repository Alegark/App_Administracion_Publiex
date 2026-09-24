import {
  isLeadTimeBasis,
  normalizeProductKeyword,
  normalizeProductSlug,
  PRODUCT_STRING_LIMITS,
  isMillimeters,
  micrometersToMillimeters,
  millimetersToMicrometers,
  type CreateProductRequest,
  type PatchProductRequest,
  type Product,
  type ProductKeyword,
  type ProductVariantInput,
  type QuantityDiscountInput,
  type ProductVariant,
  type QuantityDiscount,
  type ProductListQuery,
  type ProductCoverSummary,
  type ProductSummary,
} from "@publiex/api-contract";

import {
  inTransaction,
  RecordNotFoundError,
  RevisionConflictError,
  systemClock,
  TursoUnavailableError,
} from "./turso";
import type { SqlRow, TursoClock, TursoExecutor } from "./turso";

export class ProductSlugConflictError extends Error {
  constructor() {
    super("El slug del producto ya esta en uso.");
    this.name = "ProductSlugConflictError";
  }
}

export class DuplicateVariantSortOrderError extends Error {
  constructor() {
    super("No se permiten dos variantes con el mismo orden.");
    this.name = "DuplicateVariantSortOrderError";
  }
}

export class DuplicateDiscountSortOrderError extends Error {
  constructor() {
    super("No se permiten dos descuentos con el mismo orden.");
    this.name = "DuplicateDiscountSortOrderError";
  }
}

export class ProductValidationError extends Error {
  constructor() {
    super("El producto no tiene datos validos.");
    this.name = "ProductValidationError";
  }
}

function normalizeTrimmed(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (character) => `\\${character}`);
}

function compatibilityThicknessMillimeters(micrometers: number | null): number | null {
  return micrometers === null || micrometers % 1000 !== 0 ? null : micrometers / 1000;
}

function rowToVariant(row: SqlRow): ProductVariant {
  const micrometers =
    row.acrylic_thickness_micrometers === null || row.acrylic_thickness_micrometers === undefined
      ? row.acrylic_thickness_mm === null || row.acrylic_thickness_mm === undefined
        ? null
        : Number(row.acrylic_thickness_mm) * 1000
      : Number(row.acrylic_thickness_micrometers);
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    sort_order: Number(row.sort_order),
    name: String(row.name),
    price_minor_usd: Number(row.price_minor_usd),
    measurements_text: row.measurements_text === null ? null : String(row.measurements_text),
    acrylic_thickness_mm: micrometersToMillimeters(micrometers),
    acrylic_color: row.acrylic_color === null ? null : String(row.acrylic_color),
    is_active: Number(row.is_active) === 1,
  };
}

function rowToDiscount(row: SqlRow): QuantityDiscount {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    sort_order: Number(row.sort_order),
    minimum_quantity: Number(row.minimum_quantity),
    amount_off_minor_usd: Number(row.amount_off_minor_usd),
    is_active: Number(row.is_active) === 1,
  };
}

function rowToKeyword(row: SqlRow): ProductKeyword {
  return {
    product_id: String(row.product_id),
    sort_order: Number(row.sort_order),
    value: String(row.value),
    normalized_value: String(row.normalized_value),
  };
}

function rowToProduct(row: SqlRow): Omit<Product, "variants" | "quantity_discounts" | "keywords"> {
  return {
    id: String(row.id),
    legacy_id: row.legacy_id === null || row.legacy_id === undefined ? null : Number(row.legacy_id),
    category_id: String(row.category_id),
    name: String(row.name),
    slug: String(row.slug),
    description: row.description === null ? null : String(row.description),
    base_price_minor_usd: Number(row.base_price_minor_usd),
    lead_time_min_days: row.lead_time_min_days === null ? null : Number(row.lead_time_min_days),
    lead_time_max_days: row.lead_time_max_days === null ? null : Number(row.lead_time_max_days),
    lead_time_basis: String(row.lead_time_basis) as Product["lead_time_basis"],
    lead_time_note: row.lead_time_note === null ? null : String(row.lead_time_note),
    is_active: Number(row.is_active) === 1,
    is_web_visible: Number(row.is_web_visible) === 1,
    web_available_quantity:
      row.web_available_quantity === null ? null : Number(row.web_available_quantity),
    revision: Number(row.revision),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

interface VariantSeed {
  readonly sort_order: number;
  readonly name: string;
  readonly price_minor_usd: number;
  readonly measurements_text: string | null;
  readonly acrylic_thickness_micrometers: number | null;
  readonly acrylic_color: string | null;
  readonly is_active: boolean;
}

interface DiscountSeed {
  readonly sort_order: number;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
  readonly is_active: boolean;
}

interface KeywordSeed {
  readonly sort_order: number;
  readonly value: string;
  readonly normalized_value: string;
}

function normalizeVariantInputs(inputs: readonly ProductVariantInput[]): VariantSeed[] {
  const seen = new Set<number>();
  return (inputs ?? []).map((input) => {
    const sortOrder = Number(input.sort_order);
    if (!Number.isSafeInteger(input.sort_order) || sortOrder < 0) {
      throw new ProductValidationError();
    }
    if (seen.has(sortOrder)) throw new DuplicateVariantSortOrderError();
    seen.add(sortOrder);
    const name = normalizeTrimmed(input.name);
    if (
      !name ||
      !Number.isSafeInteger(input.price_minor_usd) ||
      Number(input.price_minor_usd) < 0
    ) {
      throw new ProductValidationError();
    }
    if (
      (input.measurements_text !== undefined &&
        input.measurements_text !== null &&
        typeof input.measurements_text !== "string") ||
      (input.acrylic_thickness_mm !== undefined &&
        input.acrylic_thickness_mm !== null &&
        !isMillimeters(input.acrylic_thickness_mm)) ||
      (input.acrylic_color !== undefined &&
        input.acrylic_color !== null &&
        typeof input.acrylic_color !== "string")
    ) {
      throw new ProductValidationError();
    }
    const measurements =
      input.measurements_text === undefined || input.measurements_text === null
        ? null
        : input.measurements_text.trim();
    const thickness = millimetersToMicrometers(input.acrylic_thickness_mm);
    const color =
      input.acrylic_color === undefined || input.acrylic_color === null
        ? null
        : input.acrylic_color.trim();
    return {
      sort_order: sortOrder,
      name,
      price_minor_usd: Number(input.price_minor_usd),
      measurements_text: measurements || null,
      acrylic_thickness_micrometers: thickness,
      acrylic_color: color || null,
      is_active: input.is_active ?? true,
    };
  });
}

function normalizeDiscountInputs(inputs: readonly QuantityDiscountInput[]): DiscountSeed[] {
  const seen = new Set<number>();
  const seenMinimumQuantities = new Set<number>();
  return (inputs ?? []).map((input) => {
    const sortOrder = Number(input.sort_order);
    if (!Number.isSafeInteger(input.sort_order) || sortOrder < 0) {
      throw new ProductValidationError();
    }
    if (seen.has(sortOrder)) throw new DuplicateDiscountSortOrderError();
    seen.add(sortOrder);
    if (
      !Number.isSafeInteger(input.minimum_quantity) ||
      Number(input.minimum_quantity) < 1 ||
      !Number.isSafeInteger(input.amount_off_minor_usd) ||
      Number(input.amount_off_minor_usd) < 0
    ) {
      throw new ProductValidationError();
    }
    const minimumQuantity = Number(input.minimum_quantity);
    if (seenMinimumQuantities.has(minimumQuantity)) throw new ProductValidationError();
    seenMinimumQuantities.add(minimumQuantity);
    return {
      sort_order: sortOrder,
      minimum_quantity: minimumQuantity,
      amount_off_minor_usd: Number(input.amount_off_minor_usd),
      is_active: input.is_active ?? true,
    };
  });
}

function normalizeKeywordInputs(inputs: readonly string[]): KeywordSeed[] {
  const seen = new Set<string>();
  return (inputs ?? []).map((input, index) => {
    if (typeof input !== "string") throw new ProductValidationError();
    const value = input.trim();
    if (!value || value.length > PRODUCT_STRING_LIMITS.keyword) {
      throw new ProductValidationError();
    }
    const normalizedValue = normalizeProductKeyword(value);
    if (!normalizedValue || seen.has(normalizedValue)) {
      throw new ProductValidationError();
    }
    seen.add(normalizedValue);
    return {
      sort_order: index + 1,
      value,
      normalized_value: normalizedValue,
    };
  });
}

export class ProductRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(query: ProductListQuery): Promise<{
    readonly products: ProductSummary[];
    readonly total: number;
    readonly limit: number;
    readonly offset: number;
  }> {
    const where = ["1 = 1"];
    const args: unknown[] = [];
    if (query.q) {
      const pattern = `%${query.q.trim().toLowerCase()}%`;
      where.push("(lower(p.name) LIKE ? OR lower(p.slug) LIKE ?)");
      args.push(pattern, pattern);
    }
    if (query.category_id) {
      where.push("p.category_id = ?");
      args.push(query.category_id);
    }
    if (query.is_active !== undefined) {
      where.push("p.is_active = ?");
      args.push(query.is_active ? 1 : 0);
    }
    if (query.is_web_visible !== undefined) {
      where.push("p.is_web_visible = ?");
      args.push(query.is_web_visible ? 1 : 0);
    }
    if (query.web_availability === "made_to_order") {
      where.push("(p.web_available_quantity IS NULL OR p.web_available_quantity = 0)");
    } else if (query.web_availability === "available") {
      where.push("p.web_available_quantity > 0");
    }

    const predicate = where.join(" AND ");
    const totalResult = await this.executor.execute(
      `SELECT COUNT(*) AS total FROM products p WHERE ${predicate}`,
      args,
    );
    const result = await this.executor.execute(
      `SELECT p.id, p.category_id, p.name, p.slug, p.base_price_minor_usd,
              p.is_active, p.is_web_visible, p.web_available_quantity,
              p.revision, p.created_at, p.updated_at,
              COUNT(CASE WHEN v.is_active = 1 THEN v.id END) AS variant_count
       FROM products p
       LEFT JOIN product_variants v ON v.product_id = p.id
       WHERE ${predicate}
       GROUP BY p.id, p.category_id, p.name, p.slug, p.base_price_minor_usd,
                p.is_active, p.is_web_visible, p.web_available_quantity,
                p.revision, p.created_at, p.updated_at
       ORDER BY p.name COLLATE NOCASE ASC, p.id ASC
       LIMIT ? OFFSET ?`,
      [...args, query.limit, query.offset],
    );

    const products = result.rows.map((row) => ({
      id: String(row.id),
      category_id: String(row.category_id),
      name: String(row.name),
      slug: String(row.slug),
      base_price_minor_usd: Number(row.base_price_minor_usd),
      is_active: Number(row.is_active) === 1,
      is_web_visible: Number(row.is_web_visible) === 1,
      web_available_quantity:
        row.web_available_quantity === null ? null : Number(row.web_available_quantity),
      revision: Number(row.revision),
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
      variant_count: Number(row.variant_count),
    }));

    const coverByProduct = new Map<string, ProductCoverSummary>();
    if (products.length > 0) {
      const productIds = products.map((product) => product.id);
      const placeholders = productIds.map(() => "?").join(", ");
      const covers = await this.executor.execute(
        `SELECT pm.product_id, pm.media_id, pm.alt_text, mo.width, mo.height
           FROM product_media pm
           JOIN media_objects mo ON mo.id = pm.media_id
          WHERE pm.product_id IN (${placeholders})
            AND mo.status = 'ready' AND mo.deleted_at IS NULL
          ORDER BY pm.product_id ASC, pm.is_cover DESC, pm.sort_order ASC, pm.media_id ASC`,
        productIds,
      );
      for (const row of covers.rows) {
        const productId = String(row.product_id);
        if (coverByProduct.has(productId)) continue;
        coverByProduct.set(productId, {
          media_id: String(row.media_id),
          alt_text:
            row.alt_text === null || row.alt_text === undefined ? null : String(row.alt_text),
          width: Number(row.width),
          height: Number(row.height),
        });
      }
    }

    return {
      products: products.map((product) => ({
        ...product,
        cover_media: coverByProduct.get(product.id) ?? null,
      })),
      total: Number(totalResult.rows[0]?.total ?? 0),
      limit: query.limit,
      offset: query.offset,
    };
  }

  async get(id: string): Promise<Product | undefined> {
    const product = await this.getProductWithExecutor(this.executor, id);
    if (!product) return undefined;
    return this.fillRelations(this.executor, product);
  }

  async listKeywordSuggestions(
    query: string,
    limit: number,
  ): Promise<readonly { value: string; normalized_value: string; usage_count: number }[]> {
    const normalizedQuery = normalizeProductKeyword(query);
    const pattern = `%${escapeLike(normalizedQuery)}%`;
    const result = await this.executor.execute(
      `SELECT MIN(value) AS value, normalized_value,
              COUNT(DISTINCT product_id) AS usage_count
         FROM product_keywords
        WHERE lower(value) LIKE ? ESCAPE '\\' OR normalized_value LIKE ? ESCAPE '\\'
        GROUP BY normalized_value
        ORDER BY usage_count DESC, MIN(value) COLLATE NOCASE ASC
        LIMIT ?`,
      [pattern, pattern, limit],
    );
    return result.rows.map((row) => ({
      value: String(row.value),
      normalized_value: String(row.normalized_value),
      usage_count: Number(row.usage_count),
    }));
  }

  async create(input: CreateProductRequest, actor: string, requestId: string): Promise<Product> {
    const name = normalizeTrimmed(input.name);
    const slug = normalizeProductSlug(input.slug ?? input.name);
    if (
      !name ||
      !slug ||
      !normalizeTrimmed(input.category_id) ||
      !Number.isSafeInteger(input.base_price_minor_usd) ||
      Number(input.base_price_minor_usd) < 0 ||
      (input.lead_time_basis !== undefined && !isLeadTimeBasis(input.lead_time_basis))
    ) {
      throw new ProductValidationError();
    }
    return inTransaction(this.executor, async (transaction) => {
      await this.assertCategoryAvailable(transaction, input.category_id.trim());
      await this.assertSlugAvailable(transaction, slug);
      const now = this.clock.nowIso();
      const id = this.clock.uuid();
      const variants = normalizeVariantInputs(input.variants ?? []);
      const discounts = normalizeDiscountInputs(input.quantity_discounts ?? []);
      const keywords = normalizeKeywordInputs(input.keywords ?? []);
      const insert = await transaction.execute(
        `INSERT INTO products (
           id, legacy_id, category_id, name, slug, description,
           base_price_minor_usd, lead_time_min_days, lead_time_max_days, lead_time_basis,
           lead_time_note, is_active, is_web_visible, web_available_quantity,
           revision, created_at, updated_at
         ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          id,
          input.category_id.trim(),
          name,
          slug,
          input.description === undefined ? null : input.description?.trim() || null,
          Number(input.base_price_minor_usd),
          input.lead_time_min_days ?? null,
          input.lead_time_max_days ?? null,
          input.lead_time_basis ?? "unspecified",
          input.lead_time_note === undefined ? null : input.lead_time_note?.trim() || null,
          input.is_active === false ? 0 : 1,
          input.is_web_visible === true ? 1 : 0,
          input.web_available_quantity ?? null,
          now,
          now,
        ],
      );
      if (insert.rowsAffected !== 1) throw new TursoUnavailableError();

      for (const variant of variants) {
        await transaction.execute(
          `INSERT INTO product_variants (
             id, product_id, sort_order, name, price_minor_usd,
             measurements_text, acrylic_thickness_mm, acrylic_thickness_micrometers,
             acrylic_color,
             is_active
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            this.clock.uuid(),
            id,
            variant.sort_order,
            variant.name,
            variant.price_minor_usd,
            variant.measurements_text,
            compatibilityThicknessMillimeters(variant.acrylic_thickness_micrometers),
            variant.acrylic_thickness_micrometers,
            variant.acrylic_color,
            variant.is_active ? 1 : 0,
          ],
        );
      }

      for (const discount of discounts) {
        await transaction.execute(
          `INSERT INTO quantity_discounts (
             id, product_id, sort_order, minimum_quantity, amount_off_minor_usd,
             is_active
           ) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            this.clock.uuid(),
            id,
            discount.sort_order,
            discount.minimum_quantity,
            discount.amount_off_minor_usd,
            discount.is_active ? 1 : 0,
          ],
        );
      }

      for (const keyword of keywords) {
        await this.insertKeyword(transaction, id, keyword);
      }

      await this.audit(actor, id, "create", requestId, now, transaction);
      const created = await this.getWithExecutor(transaction, id);
      if (!created) throw new TursoUnavailableError();
      return created;
    });
  }

  async update(
    id: string,
    patch: PatchProductRequest,
    expectedRevision: number,
    actor: string,
    requestId: string,
  ): Promise<Product> {
    return inTransaction(this.executor, async (transaction) => {
      const current = await this.getProductWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();

      const variants =
        patch.variants === undefined ? undefined : normalizeVariantInputs(patch.variants);
      const discounts =
        patch.quantity_discounts === undefined
          ? undefined
          : normalizeDiscountInputs(patch.quantity_discounts);
      const keywords =
        patch.keywords === undefined ? undefined : normalizeKeywordInputs(patch.keywords);

      const assignments: string[] = [];
      const values: unknown[] = [];
      if (Object.prototype.hasOwnProperty.call(patch, "name")) {
        const name = normalizeTrimmed(patch.name);
        if (!name) throw new ProductValidationError();
        assignments.push("name = ?");
        values.push(name);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "slug")) {
        const slug = normalizeProductSlug(patch.slug ?? "");
        if (!slug) throw new ProductValidationError();
        await this.assertSlugAvailable(transaction, slug, id);
        assignments.push("slug = ?");
        values.push(slug);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "category_id")) {
        const categoryId = normalizeTrimmed(patch.category_id);
        if (!categoryId) throw new ProductValidationError();
        await this.assertCategoryAvailable(transaction, categoryId);
        assignments.push("category_id = ?");
        values.push(categoryId);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "description")) {
        assignments.push("description = ?");
        values.push(patch.description?.trim() || null);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "base_price_minor_usd")) {
        const price = Number(patch.base_price_minor_usd);
        if (!Number.isSafeInteger(price) || price < 0) throw new ProductValidationError();
        assignments.push("base_price_minor_usd = ?");
        values.push(price);
      }
      for (const field of ["lead_time_min_days", "lead_time_max_days"] as const) {
        if (Object.prototype.hasOwnProperty.call(patch, field)) {
          const value = patch[field] ?? null;
          if (value !== null && (!Number.isSafeInteger(value) || value < 0)) {
            throw new ProductValidationError();
          }
          assignments.push(`${field} = ?`);
          values.push(value);
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, "lead_time_basis")) {
        if (!isLeadTimeBasis(patch.lead_time_basis)) throw new ProductValidationError();
        assignments.push("lead_time_basis = ?");
        values.push(patch.lead_time_basis);
      }
      if (Object.prototype.hasOwnProperty.call(patch, "lead_time_note")) {
        assignments.push("lead_time_note = ?");
        values.push(patch.lead_time_note?.trim() || null);
      }
      for (const field of ["is_active", "is_web_visible"] as const) {
        if (Object.prototype.hasOwnProperty.call(patch, field)) {
          assignments.push(`${field} = ?`);
          values.push(patch[field] === true ? 1 : 0);
        }
      }
      if (Object.prototype.hasOwnProperty.call(patch, "web_available_quantity")) {
        const quantity = patch.web_available_quantity ?? null;
        if (quantity !== null && (!Number.isSafeInteger(quantity) || quantity < 0)) {
          throw new ProductValidationError();
        }
        assignments.push("web_available_quantity = ?");
        values.push(quantity);
      }
      const hasCollectionReplacement =
        patch.variants !== undefined ||
        patch.quantity_discounts !== undefined ||
        patch.keywords !== undefined;
      if (assignments.length === 0 && !hasCollectionReplacement) throw new ProductValidationError();

      const now = this.clock.nowIso();
      const setClause = assignments.length > 0 ? `${assignments.join(", ")}, ` : "";
      const result = await transaction.execute(
        `UPDATE products SET ${setClause}revision = revision + 1, updated_at = ?
         WHERE id = ? AND revision = ?`,
        [...values, now, id, expectedRevision],
      );
      if (result.rowsAffected !== 1) {
        const latest = await this.getProductWithExecutor(transaction, id);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }

      if (patch.variants !== undefined) {
        await transaction.execute("DELETE FROM product_variants WHERE product_id = ?", [id]);
        for (const variant of variants ?? []) {
          await this.insertVariant(transaction, id, variant);
        }
      }
      if (patch.quantity_discounts !== undefined) {
        await transaction.execute("DELETE FROM quantity_discounts WHERE product_id = ?", [id]);
        for (const discount of discounts ?? []) {
          await this.insertDiscount(transaction, id, discount);
        }
      }
      if (patch.keywords !== undefined) {
        await transaction.execute("DELETE FROM product_keywords WHERE product_id = ?", [id]);
        for (const keyword of keywords ?? []) {
          await this.insertKeyword(transaction, id, keyword);
        }
      }

      await this.audit(actor, id, "update", requestId, now, transaction);
      const updated = await this.getWithExecutor(transaction, id);
      if (!updated) throw new TursoUnavailableError();
      return updated;
    });
  }

  private async assertSlugAvailable(
    executor: TursoExecutor,
    slug: string,
    excludedId?: string,
  ): Promise<void> {
    const result = await executor.execute(
      excludedId
        ? "SELECT id FROM products WHERE slug = ? AND id <> ?"
        : "SELECT id FROM products WHERE slug = ?",
      excludedId ? [slug, excludedId] : [slug],
    );
    if (result.rows.length > 0) throw new ProductSlugConflictError();
  }

  private async assertCategoryAvailable(
    executor: TursoExecutor,
    categoryId: string,
  ): Promise<void> {
    const result = await executor.execute("SELECT id FROM categories WHERE id = ?", [categoryId]);
    if (result.rows.length === 0) throw new ProductValidationError();
  }

  private async getProductWithExecutor(
    executor: TursoExecutor,
    id: string,
  ): Promise<Omit<Product, "variants" | "quantity_discounts" | "keywords"> | undefined> {
    const result = await executor.execute(
      `SELECT id, legacy_id, category_id, name, slug, description,
              base_price_minor_usd, lead_time_min_days, lead_time_max_days, lead_time_basis,
              lead_time_note, is_active, is_web_visible, web_available_quantity,
              revision, created_at, updated_at
       FROM products WHERE id = ?`,
      [id],
    );
    const row = result.rows[0];
    return row ? rowToProduct(row) : undefined;
  }

  private async getWithExecutor(executor: TursoExecutor, id: string): Promise<Product | undefined> {
    const product = await this.getProductWithExecutor(executor, id);
    if (!product) return undefined;
    return this.fillRelations(executor, product);
  }

  private async fillRelations(
    executor: TursoExecutor,
    product: Omit<Product, "variants" | "quantity_discounts" | "keywords">,
  ): Promise<Product> {
    const variants = await executor.execute(
      `SELECT id, product_id, sort_order, name, price_minor_usd,
              measurements_text, acrylic_thickness_mm, acrylic_thickness_micrometers,
              acrylic_color,
              is_active
       FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC`,
      [product.id],
    );
    const discounts = await executor.execute(
      `SELECT id, product_id, sort_order, minimum_quantity, amount_off_minor_usd,
              is_active
       FROM quantity_discounts WHERE product_id = ? ORDER BY sort_order ASC`,
      [product.id],
    );
    const keywords = await executor.execute(
      `SELECT product_id, sort_order, value, normalized_value
       FROM product_keywords WHERE product_id = ? ORDER BY sort_order ASC`,
      [product.id],
    );
    return {
      ...product,
      variants: variants.rows.map(rowToVariant),
      quantity_discounts: discounts.rows.map(rowToDiscount),
      keywords: keywords.rows.map(rowToKeyword),
    };
  }

  private async insertVariant(
    executor: TursoExecutor,
    productId: string,
    variant: VariantSeed,
  ): Promise<void> {
    const insert = await executor.execute(
      `INSERT INTO product_variants (
         id, product_id, sort_order, name, price_minor_usd,
         measurements_text, acrylic_thickness_mm, acrylic_thickness_micrometers,
         acrylic_color,
         is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        this.clock.uuid(),
        productId,
        variant.sort_order,
        variant.name,
        variant.price_minor_usd,
        variant.measurements_text,
        compatibilityThicknessMillimeters(variant.acrylic_thickness_micrometers),
        variant.acrylic_thickness_micrometers,
        variant.acrylic_color,
        variant.is_active ? 1 : 0,
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
  }

  private async insertDiscount(
    executor: TursoExecutor,
    productId: string,
    discount: DiscountSeed,
  ): Promise<void> {
    const insert = await executor.execute(
      `INSERT INTO quantity_discounts (
         id, product_id, sort_order, minimum_quantity, amount_off_minor_usd,
         is_active
       ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        this.clock.uuid(),
        productId,
        discount.sort_order,
        discount.minimum_quantity,
        discount.amount_off_minor_usd,
        discount.is_active ? 1 : 0,
      ],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
  }

  private async insertKeyword(
    executor: TursoExecutor,
    productId: string,
    keyword: KeywordSeed,
  ): Promise<void> {
    const insert = await executor.execute(
      `INSERT INTO product_keywords (product_id, sort_order, value, normalized_value)
       VALUES (?, ?, ?, ?)`,
      [productId, keyword.sort_order, keyword.value, keyword.normalized_value],
    );
    if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create" | "update",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor = this.executor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "products", entityId, action, occurredAt, requestId],
    );
  }
}
