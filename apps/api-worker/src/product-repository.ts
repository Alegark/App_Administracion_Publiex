import type {
  CreateProductRequest,
  PatchProductRequest,
  Product,
  ProductKeyword,
  ProductListQuery,
  ProductSummary,
  ProductVariant,
  ProductVariantInput,
  QuantityDiscount,
  QuantityDiscountInput,
} from "@publiex/api-contract";
import {
  normalizeProductKeyword,
  normalizeProductSlug,
  PRODUCT_STRING_LIMITS,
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

export class ProductValidationError extends Error {
  constructor(message = "El producto no tiene datos validos.") {
    super(message);
    this.name = "ProductValidationError";
  }
}

function normalizeText(value: unknown, limit: number, required = true): string | null {
  if (typeof value !== "string") return required ? null : null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > limit) return null;
  return trimmed;
}

function normalizeNullableText(value: unknown, limit: number): string | null {
  if (value === null || value === undefined || value === "") return null;
  return normalizeText(value, limit, false);
}

function nonNegativeInteger(value: unknown): number | null {
  return Number.isSafeInteger(value) && Number(value) >= 0 ? Number(value) : null;
}

function positiveInteger(value: unknown): number | null {
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : null;
}

function bool(value: unknown, fallback: boolean): boolean {
  return value === undefined ? fallback : value === true;
}

function rowBool(value: unknown): boolean {
  return Number(value) === 1;
}

function rowNullableNumber(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function normalizeSlug(value: string, field: string): string {
  const slug = normalizeProductSlug(value);
  if (!slug || slug.length > 200) throw new ProductValidationError(`El ${field} no es valido.`);
  return slug;
}

function normalizeVariant(input: ProductVariantInput): {
  readonly id?: string;
  readonly name: string;
  readonly price_minor_usd: number;
  readonly measurements_text: string | null;
  readonly acrylic_thickness_mm: number | null;
  readonly acrylic_color: string | null;
  readonly is_active: boolean;
} {
  const name = normalizeText(input.name, PRODUCT_STRING_LIMITS.variant_name);
  const price = nonNegativeInteger(input.price_minor_usd);
  const thickness =
    input.acrylic_thickness_mm === null || input.acrylic_thickness_mm === undefined
      ? null
      : nonNegativeInteger(input.acrylic_thickness_mm);
  if (!name || price === null || (input.acrylic_thickness_mm != null && thickness === null)) {
    throw new ProductValidationError("Una variante no tiene datos validos.");
  }
  return {
    id: input.id,
    name,
    price_minor_usd: price,
    measurements_text: normalizeNullableText(
      input.measurements_text,
      PRODUCT_STRING_LIMITS.measurements_text,
    ),
    acrylic_thickness_mm: thickness,
    acrylic_color: normalizeNullableText(input.acrylic_color, PRODUCT_STRING_LIMITS.acrylic_color),
    is_active: bool(input.is_active, true),
  };
}

function normalizeDiscount(input: QuantityDiscountInput): {
  readonly id?: string;
  readonly minimum_quantity: number;
  readonly amount_off_minor_usd: number;
  readonly is_active: boolean;
} {
  const minimum = positiveInteger(input.minimum_quantity);
  const amount = nonNegativeInteger(input.amount_off_minor_usd);
  if (minimum === null || amount === null) {
    throw new ProductValidationError("Una oferta por cantidad no tiene datos validos.");
  }
  return {
    id: input.id,
    minimum_quantity: minimum,
    amount_off_minor_usd: amount,
    is_active: bool(input.is_active, true),
  };
}

type NormalizedVariant = ReturnType<typeof normalizeVariant>;
type NormalizedDiscount = ReturnType<typeof normalizeDiscount>;
type NormalizedPatch = {
  category_id?: string;
  name?: string;
  slug?: string;
  description?: string | null;
  base_price_minor_usd?: number;
  lead_time_min_days?: number | null;
  lead_time_max_days?: number | null;
  lead_time_basis?: "calendar_days" | "business_days" | "unspecified";
  lead_time_note?: string | null;
  is_active?: boolean;
  is_web_visible?: boolean;
  web_available_quantity?: number | null;
  variants?: readonly NormalizedVariant[];
  keywords?: readonly string[];
  quantity_discounts?: readonly NormalizedDiscount[];
};

function normalizeKeywords(input: readonly string[] | undefined): readonly string[] {
  if (!input) return [];
  const seen = new Set<string>();
  const values: string[] = [];
  for (const raw of input) {
    const value = normalizeText(raw, PRODUCT_STRING_LIMITS.keyword);
    const normalized = value ? normalizeProductKeyword(value) : null;
    if (!value || !normalized) throw new ProductValidationError("Una palabra clave no es valida.");
    if (seen.has(normalized)) throw new ProductValidationError("Hay palabras clave repetidas.");
    seen.add(normalized);
    values.push(value);
  }
  return values;
}

function rowToVariant(row: SqlRow): ProductVariant {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    sort_order: Number(row.sort_order),
    name: String(row.name),
    price_minor_usd: Number(row.price_minor_usd),
    measurements_text: row.measurements_text == null ? null : String(row.measurements_text),
    acrylic_thickness_mm:
      row.acrylic_thickness_mm == null ? null : Number(row.acrylic_thickness_mm),
    acrylic_color: row.acrylic_color == null ? null : String(row.acrylic_color),
    is_active: rowBool(row.is_active),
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

function rowToDiscount(row: SqlRow): QuantityDiscount {
  return {
    id: String(row.id),
    product_id: String(row.product_id),
    sort_order: Number(row.sort_order),
    minimum_quantity: Number(row.minimum_quantity),
    amount_off_minor_usd: Number(row.amount_off_minor_usd),
    is_active: rowBool(row.is_active),
  };
}

function rowToSummary(row: SqlRow): ProductSummary {
  return {
    id: String(row.id),
    legacy_id: rowNullableNumber(row.legacy_id),
    category_id: String(row.category_id),
    category_name: String(row.category_name),
    name: String(row.name),
    slug: String(row.slug),
    base_price_minor_usd: Number(row.base_price_minor_usd),
    is_active: rowBool(row.is_active),
    is_web_visible: rowBool(row.is_web_visible),
    web_available_quantity: rowNullableNumber(row.web_available_quantity),
    variant_count: Number(row.variant_count),
    keyword_count: Number(row.keyword_count),
    quantity_discount_count: Number(row.quantity_discount_count),
    revision: Number(row.revision),
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  };
}

export class ProductRepository {
  constructor(
    private readonly executor: TursoExecutor,
    private readonly clock: TursoClock = systemClock,
  ) {}

  async list(query: ProductListQuery): Promise<{
    readonly products: readonly ProductSummary[];
    readonly total: number;
    readonly limit: number;
    readonly offset: number;
  }> {
    const where: string[] = [];
    const args: unknown[] = [];
    if (query.q) {
      const pattern = `%${query.q}%`;
      where.push(
        "(p.name LIKE ? COLLATE NOCASE OR p.slug LIKE ? COLLATE NOCASE OR c.name LIKE ? COLLATE NOCASE)",
      );
      args.push(pattern, pattern, pattern);
    }
    if (query.visibility === "web") where.push("p.is_web_visible = 1");
    if (query.visibility === "internal") where.push("p.is_web_visible = 0");
    if (query.availability === "encargo") {
      where.push("(p.web_available_quantity IS NULL OR p.web_available_quantity = 0)");
    }
    const predicate = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
    const count = await this.executor.execute(
      `SELECT COUNT(*) AS total
       FROM products p JOIN categories c ON c.id = p.category_id
       ${predicate}`,
      args,
    );
    const total = Number(count.rows[0]?.total ?? 0);
    const result = await this.executor.execute(
      `SELECT p.id, p.legacy_id, p.category_id, c.name AS category_name, p.name, p.slug,
              p.base_price_minor_usd, p.is_active, p.is_web_visible, p.web_available_quantity,
              (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id) AS variant_count,
              (SELECT COUNT(*) FROM product_keywords k WHERE k.product_id = p.id) AS keyword_count,
              (SELECT COUNT(*) FROM quantity_discounts d WHERE d.product_id = p.id) AS quantity_discount_count,
              p.revision, p.created_at, p.updated_at
       FROM products p JOIN categories c ON c.id = p.category_id
       ${predicate}
       ORDER BY p.is_active DESC, p.name COLLATE NOCASE ASC
       LIMIT ? OFFSET ?`,
      [...args, query.limit, query.offset],
    );
    return {
      products: result.rows.map(rowToSummary),
      total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async get(id: string): Promise<Product | undefined> {
    return this.getWithExecutor(this.executor, id);
  }

  async create(input: CreateProductRequest, actor: string, requestId: string): Promise<Product> {
    const values = this.normalizeCreate(input);
    await this.assertCategory(this.executor, values.category_id);
    return inTransaction(this.executor, async (transaction) => {
      await this.assertCategory(transaction, values.category_id);
      await this.assertSlugAvailable(transaction, values.slug);
      const now = this.clock.nowIso();
      const id = this.clock.uuid();
      const insert = await transaction.execute(
        `INSERT INTO products (
           id, legacy_id, category_id, name, slug, description, base_price_minor_usd,
           lead_time_min_days, lead_time_max_days, lead_time_basis, lead_time_note,
           is_active, is_web_visible, web_available_quantity, revision, created_at, updated_at
         ) VALUES (?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          id,
          values.category_id,
          values.name,
          values.slug,
          values.description,
          values.base_price_minor_usd,
          values.lead_time_min_days,
          values.lead_time_max_days,
          values.lead_time_basis,
          values.lead_time_note,
          values.is_active ? 1 : 0,
          values.is_web_visible ? 1 : 0,
          values.web_available_quantity,
          now,
          now,
        ],
      );
      if (insert.rowsAffected !== 1) throw new TursoUnavailableError();
      await this.writeVariants(transaction, id, values.variants);
      await this.writeKeywords(transaction, id, values.keywords);
      await this.writeDiscounts(transaction, id, values.quantity_discounts);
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
      const current = await this.getWithExecutor(transaction, id);
      if (!current) throw new RecordNotFoundError();
      const normalized = this.normalizePatch(patch, current);
      if (normalized.category_id !== undefined)
        await this.assertCategory(transaction, normalized.category_id);
      if (normalized.slug !== undefined)
        await this.assertSlugAvailable(transaction, normalized.slug, id);

      const assignments: string[] = [];
      const values: unknown[] = [];
      const scalarFields = [
        "category_id",
        "name",
        "slug",
        "description",
        "base_price_minor_usd",
        "lead_time_min_days",
        "lead_time_max_days",
        "lead_time_basis",
        "lead_time_note",
        "is_active",
        "is_web_visible",
        "web_available_quantity",
      ] as const;
      for (const field of scalarFields) {
        if (!(field in normalized)) continue;
        assignments.push(`${field} = ?`);
        const value = normalized[field];
        if (field === "is_active" || field === "is_web_visible") {
          values.push(value ? 1 : 0);
        } else {
          values.push(value === undefined ? null : value);
        }
      }
      const hasCollections =
        normalized.variants !== undefined ||
        normalized.keywords !== undefined ||
        normalized.quantity_discounts !== undefined;
      if (assignments.length === 0 && !hasCollections) throw new ProductValidationError();

      const now = this.clock.nowIso();
      const updated = await transaction.execute(
        `UPDATE products SET ${assignments.length > 0 ? `${assignments.join(", ")}, ` : ""}
         revision = revision + 1, updated_at = ? WHERE id = ? AND revision = ?`,
        [...values, now, id, expectedRevision],
      );
      if (updated.rowsAffected !== 1) {
        const latest = await this.getWithExecutor(transaction, id);
        if (!latest) throw new RecordNotFoundError();
        throw new RevisionConflictError();
      }

      if (normalized.variants !== undefined)
        await this.replaceVariants(transaction, id, normalized.variants);
      if (normalized.keywords !== undefined)
        await this.writeKeywords(transaction, id, normalized.keywords);
      if (normalized.quantity_discounts !== undefined) {
        await this.replaceDiscounts(transaction, id, normalized.quantity_discounts);
      }
      await this.audit(actor, id, "update", requestId, now, transaction);
      const result = await this.getWithExecutor(transaction, id);
      if (!result) throw new TursoUnavailableError();
      return result;
    });
  }

  private normalizeCreate(input: CreateProductRequest) {
    const categoryId = normalizeText(input.category_id, 100);
    const name = normalizeText(input.name, PRODUCT_STRING_LIMITS.name);
    const price = nonNegativeInteger(input.base_price_minor_usd);
    const slug = normalizeSlug(input.slug?.trim() || input.name, "slug");
    if (!categoryId || !name || price === null) throw new ProductValidationError();
    const lead = this.normalizeLeadTime(input);
    const variants = this.normalizeVariants(input.variants);
    const keywords = normalizeKeywords(input.keywords);
    const discounts = this.normalizeDiscounts(input.quantity_discounts);
    return {
      category_id: categoryId,
      name,
      slug,
      description: normalizeNullableText(input.description, PRODUCT_STRING_LIMITS.description),
      base_price_minor_usd: price,
      ...lead,
      is_active: bool(input.is_active, true),
      is_web_visible: bool(input.is_web_visible, false),
      web_available_quantity:
        input.web_available_quantity === null || input.web_available_quantity === undefined
          ? null
          : nonNegativeInteger(input.web_available_quantity),
      variants,
      keywords,
      quantity_discounts: discounts,
    };
  }

  private normalizePatch(patch: PatchProductRequest, current: Product): NormalizedPatch {
    const normalized: Record<string, unknown> = {};
    if (patch.category_id !== undefined) {
      const categoryId = normalizeText(patch.category_id, 100);
      if (!categoryId) throw new ProductValidationError();
      normalized.category_id = categoryId;
    }
    if (patch.name !== undefined) {
      const name = normalizeText(patch.name, PRODUCT_STRING_LIMITS.name);
      if (!name) throw new ProductValidationError();
      normalized.name = name;
    }
    if (patch.slug !== undefined) normalized.slug = normalizeSlug(patch.slug, "slug");
    if (patch.description !== undefined) {
      normalized.description = normalizeNullableText(
        patch.description,
        PRODUCT_STRING_LIMITS.description,
      );
    }
    if (patch.base_price_minor_usd !== undefined) {
      const price = nonNegativeInteger(patch.base_price_minor_usd);
      if (price === null) throw new ProductValidationError();
      normalized.base_price_minor_usd = price;
    }
    if (
      patch.lead_time_min_days !== undefined ||
      patch.lead_time_max_days !== undefined ||
      patch.lead_time_basis !== undefined ||
      patch.lead_time_note !== undefined
    ) {
      const lead = this.normalizeLeadTime({
        lead_time_min_days:
          patch.lead_time_min_days === undefined
            ? current.lead_time_min_days
            : patch.lead_time_min_days,
        lead_time_max_days:
          patch.lead_time_max_days === undefined
            ? current.lead_time_max_days
            : patch.lead_time_max_days,
        lead_time_basis:
          patch.lead_time_basis === undefined ? current.lead_time_basis : patch.lead_time_basis,
        lead_time_note:
          patch.lead_time_note === undefined ? current.lead_time_note : patch.lead_time_note,
      });
      Object.assign(normalized, lead);
    }
    for (const field of ["is_active", "is_web_visible"] as const) {
      if (patch[field] !== undefined) normalized[field] = patch[field];
    }
    if (patch.web_available_quantity !== undefined) {
      normalized.web_available_quantity =
        patch.web_available_quantity === null
          ? null
          : nonNegativeInteger(patch.web_available_quantity);
      if (patch.web_available_quantity !== null && normalized.web_available_quantity === null) {
        throw new ProductValidationError();
      }
    }
    if (patch.variants !== undefined) normalized.variants = this.normalizeVariants(patch.variants);
    if (patch.keywords !== undefined) normalized.keywords = normalizeKeywords(patch.keywords);
    if (patch.quantity_discounts !== undefined) {
      normalized.quantity_discounts = this.normalizeDiscounts(patch.quantity_discounts);
    }
    return normalized as NormalizedPatch;
  }

  private normalizeLeadTime(input: {
    lead_time_min_days?: number | null;
    lead_time_max_days?: number | null;
    lead_time_basis?: "calendar_days" | "business_days" | "unspecified";
    lead_time_note?: string | null;
  }) {
    const min =
      input.lead_time_min_days == null ? null : nonNegativeInteger(input.lead_time_min_days);
    const max =
      input.lead_time_max_days == null ? null : nonNegativeInteger(input.lead_time_max_days);
    if (
      (input.lead_time_min_days != null && min === null) ||
      (input.lead_time_max_days != null && max === null)
    ) {
      throw new ProductValidationError("El tiempo de entrega no es valido.");
    }
    if (min !== null && max !== null && max < min) {
      throw new ProductValidationError("El rango de entrega no es valido.");
    }
    const basis = input.lead_time_basis ?? "unspecified";
    if (basis !== "calendar_days" && basis !== "business_days" && basis !== "unspecified") {
      throw new ProductValidationError("La base del tiempo de entrega no es valida.");
    }
    return {
      lead_time_min_days: min,
      lead_time_max_days: max,
      lead_time_basis: basis,
      lead_time_note: normalizeNullableText(
        input.lead_time_note,
        PRODUCT_STRING_LIMITS.lead_time_note,
      ),
    } as const;
  }

  private normalizeVariants(input: readonly ProductVariantInput[] | undefined) {
    const variants = input ?? [];
    const names = new Set<string>();
    return variants.map((item) => {
      const variant = normalizeVariant(item);
      const key = variant.name.toLocaleLowerCase();
      if (names.has(key)) throw new ProductValidationError("Hay variantes repetidas.");
      names.add(key);
      return variant;
    });
  }

  private normalizeDiscounts(input: readonly QuantityDiscountInput[] | undefined) {
    const discounts = input ?? [];
    const quantities = new Set<number>();
    return discounts.map((item) => {
      const discount = normalizeDiscount(item);
      if (quantities.has(discount.minimum_quantity)) {
        throw new ProductValidationError("Hay ofertas con la misma cantidad minima.");
      }
      quantities.add(discount.minimum_quantity);
      return discount;
    });
  }

  private async assertCategory(executor: TursoExecutor, categoryId: string): Promise<void> {
    const result = await executor.execute("SELECT id FROM categories WHERE id = ?", [categoryId]);
    if (result.rows.length === 0) throw new ProductValidationError("La categoria no existe.");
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

  private async getWithExecutor(executor: TursoExecutor, id: string): Promise<Product | undefined> {
    const summaryResult = await executor.execute(
      `SELECT p.id, p.legacy_id, p.category_id, c.name AS category_name, p.name, p.slug,
              p.base_price_minor_usd, p.is_active, p.is_web_visible, p.web_available_quantity,
              (SELECT COUNT(*) FROM product_variants v WHERE v.product_id = p.id) AS variant_count,
              (SELECT COUNT(*) FROM product_keywords k WHERE k.product_id = p.id) AS keyword_count,
              (SELECT COUNT(*) FROM quantity_discounts d WHERE d.product_id = p.id) AS quantity_discount_count,
              p.revision, p.created_at, p.updated_at,
              p.description, p.lead_time_min_days, p.lead_time_max_days,
              p.lead_time_basis, p.lead_time_note
       FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?`,
      [id],
    );
    const row = summaryResult.rows[0];
    if (!row) return undefined;
    const variants = await executor.execute(
      `SELECT id, product_id, sort_order, name, price_minor_usd, measurements_text,
              acrylic_thickness_mm, acrylic_color, is_active
       FROM product_variants WHERE product_id = ? ORDER BY sort_order ASC`,
      [id],
    );
    const keywords = await executor.execute(
      `SELECT product_id, sort_order, value, normalized_value
       FROM product_keywords WHERE product_id = ? ORDER BY sort_order ASC`,
      [id],
    );
    const discounts = await executor.execute(
      `SELECT id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active
       FROM quantity_discounts WHERE product_id = ? ORDER BY sort_order ASC`,
      [id],
    );
    return {
      ...rowToSummary(row),
      description: row.description == null ? null : String(row.description),
      lead_time_min_days: rowNullableNumber(row.lead_time_min_days),
      lead_time_max_days: rowNullableNumber(row.lead_time_max_days),
      lead_time_basis: String(row.lead_time_basis) as Product["lead_time_basis"],
      lead_time_note: row.lead_time_note == null ? null : String(row.lead_time_note),
      variants: variants.rows.map(rowToVariant),
      keywords: keywords.rows.map(rowToKeyword),
      quantity_discounts: discounts.rows.map(rowToDiscount),
    };
  }

  private async writeVariants(
    executor: TursoExecutor,
    productId: string,
    variants: readonly NormalizedVariant[],
    startIndex = 0,
  ): Promise<void> {
    for (const [index, variant] of variants.entries()) {
      await executor.execute(
        `INSERT INTO product_variants
         (id, product_id, sort_order, name, price_minor_usd, measurements_text,
          acrylic_thickness_mm, acrylic_color, is_active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          productId,
          startIndex + index,
          variant.name,
          variant.price_minor_usd,
          variant.measurements_text,
          variant.acrylic_thickness_mm,
          variant.acrylic_color,
          variant.is_active ? 1 : 0,
        ],
      );
    }
  }

  private async replaceVariants(
    executor: TursoExecutor,
    productId: string,
    variants: readonly NormalizedVariant[],
  ): Promise<void> {
    const existing = await executor.execute(
      "SELECT id FROM product_variants WHERE product_id = ?",
      [productId],
    );
    const incomingIds = new Set(variants.flatMap((variant) => (variant.id ? [variant.id] : [])));
    for (const row of existing.rows) {
      if (!incomingIds.has(String(row.id))) {
        await executor.execute("DELETE FROM product_variants WHERE id = ? AND product_id = ?", [
          row.id,
          productId,
        ]);
      }
    }
    await executor.execute(
      "UPDATE product_variants SET sort_order = sort_order + 100000 WHERE product_id = ?",
      [productId],
    );
    for (const [index, variant] of variants.entries()) {
      if (variant.id) {
        const result = await executor.execute(
          `UPDATE product_variants SET sort_order = ?, name = ?, price_minor_usd = ?,
           measurements_text = ?, acrylic_thickness_mm = ?, acrylic_color = ?, is_active = ?
           WHERE id = ? AND product_id = ?`,
          [
            index,
            variant.name,
            variant.price_minor_usd,
            variant.measurements_text,
            variant.acrylic_thickness_mm,
            variant.acrylic_color,
            variant.is_active ? 1 : 0,
            variant.id,
            productId,
          ],
        );
        if (result.rowsAffected !== 1)
          throw new ProductValidationError("La variante no pertenece al producto.");
      } else {
        await this.writeVariants(executor, productId, [variant], index);
      }
    }
  }

  private async writeKeywords(
    executor: TursoExecutor,
    productId: string,
    keywords: readonly string[],
  ): Promise<void> {
    await executor.execute("DELETE FROM product_keywords WHERE product_id = ?", [productId]);
    for (const [index, value] of keywords.entries()) {
      const normalized = normalizeProductKeyword(value);
      if (!normalized) throw new ProductValidationError();
      await executor.execute(
        `INSERT INTO product_keywords (product_id, sort_order, value, normalized_value)
         VALUES (?, ?, ?, ?)`,
        [productId, index, value, normalized],
      );
    }
  }

  private async writeDiscounts(
    executor: TursoExecutor,
    productId: string,
    discounts: readonly NormalizedDiscount[],
  ): Promise<void> {
    for (const [index, discount] of discounts.entries()) {
      await executor.execute(
        `INSERT INTO quantity_discounts
         (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          this.clock.uuid(),
          productId,
          index,
          discount.minimum_quantity,
          discount.amount_off_minor_usd,
          discount.is_active ? 1 : 0,
        ],
      );
    }
  }

  private async replaceDiscounts(
    executor: TursoExecutor,
    productId: string,
    discounts: readonly NormalizedDiscount[],
  ): Promise<void> {
    const existing = await executor.execute(
      "SELECT id FROM quantity_discounts WHERE product_id = ?",
      [productId],
    );
    const incomingIds = new Set(
      discounts.flatMap((discount) => (discount.id ? [discount.id] : [])),
    );
    for (const row of existing.rows) {
      if (!incomingIds.has(String(row.id))) {
        await executor.execute("DELETE FROM quantity_discounts WHERE id = ? AND product_id = ?", [
          row.id,
          productId,
        ]);
      }
    }
    await executor.execute(
      "UPDATE quantity_discounts SET sort_order = sort_order + 100000 WHERE product_id = ?",
      [productId],
    );
    for (const [index, discount] of discounts.entries()) {
      if (discount.id) {
        const result = await executor.execute(
          `UPDATE quantity_discounts SET sort_order = ?, minimum_quantity = ?,
           amount_off_minor_usd = ?, is_active = ? WHERE id = ? AND product_id = ?`,
          [
            index,
            discount.minimum_quantity,
            discount.amount_off_minor_usd,
            discount.is_active ? 1 : 0,
            discount.id,
            productId,
          ],
        );
        if (result.rowsAffected !== 1)
          throw new ProductValidationError("La oferta no pertenece al producto.");
      } else {
        await executor.execute(
          `INSERT INTO quantity_discounts
           (id, product_id, sort_order, minimum_quantity, amount_off_minor_usd, is_active)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            this.clock.uuid(),
            productId,
            index,
            discount.minimum_quantity,
            discount.amount_off_minor_usd,
            discount.is_active ? 1 : 0,
          ],
        );
      }
    }
  }

  private async audit(
    actor: string,
    entityId: string,
    action: "create" | "update",
    requestId: string,
    occurredAt: string,
    executor: TursoExecutor,
  ): Promise<void> {
    await executor.execute(
      `INSERT INTO audit_log
       (id, actor_subject, entity_type, entity_id, action, occurred_at, request_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [this.clock.uuid(), actor, "products", entityId, action, occurredAt, requestId],
    );
  }
}
