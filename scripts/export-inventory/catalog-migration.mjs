import { createHash } from "node:crypto";

const MICROMETERS_PER_CENTIMETER = 10_000;
const MINOR_UNITS_PER_USD = 100;

function decimalToScaled(value, scale, label) {
  const text = String(value ?? "")
    .trim()
    .replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/u.test(text)) {
    throw new TypeError(`${label} debe ser un decimal no negativo.`);
  }

  const [whole, fraction = ""] = text.split(".");
  const scaleDigits = String(scale).length - 1;
  if (fraction.length > scaleDigits && /[1-9]/u.test(fraction.slice(scaleDigits))) {
    throw new RangeError(`${label} supera la precision soportada.`);
  }
  const paddedFraction = fraction.padEnd(scaleDigits, "0").slice(0, scaleDigits);
  const scaled = BigInt(whole) * BigInt(scale) + BigInt(paddedFraction || "0");
  if (scaled > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError(`${label} es demasiado grande.`);
  }
  return Number(scaled);
}

export function legacyCentimetersToMicrometers(value) {
  return decimalToScaled(value, MICROMETERS_PER_CENTIMETER, "El espesor legacy");
}

function usdToMinor(value) {
  return decimalToScaled(value, MINOR_UNITS_PER_USD, "El importe");
}

function asArray(value, name) {
  if (!Array.isArray(value)) throw new TypeError(`${name} debe ser un arreglo.`);
  return value;
}

function asNonEmptyString(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(`${name} debe ser texto no vacio.`);
  }
  return value.trim();
}

function asInteger(value, name, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new TypeError(`${name} debe ser un entero valido.`);
  }
  return value;
}

function timestamp(value, fallback, name) {
  const candidate = value ?? fallback;
  const parsed = new Date(candidate);
  if (Number.isNaN(parsed.valueOf())) throw new TypeError(`${name} no es una fecha valida.`);
  return parsed.toISOString();
}

function stableUuid(kind, value) {
  const hex = createHash("sha256")
    .update(`publiex:supabase:${kind}:${String(value)}`)
    .digest("hex")
    .slice(0, 32);
  const versioned = `${hex.slice(0, 12)}5${hex.slice(13, 16)}`;
  const variant = `${(Number.parseInt(hex[16], 16) & 0x3) | 0x8}${hex.slice(17)}`;
  return `${versioned.slice(0, 8)}-${versioned.slice(8, 12)}-${versioned.slice(12, 16)}-${variant.slice(0, 4)}-${variant.slice(4, 16)}`;
}

function normalizeKeyword(value) {
  return asNonEmptyString(value, "keyword")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

function deliveryTime(value, productId) {
  const text = asNonEmptyString(value, `products[${productId}].delivery_time`);
  const matches = [...text.matchAll(/\d+/gu)].map((match) => Number(match[0]));
  if (matches.length === 0 || matches.length > 2) {
    throw new TypeError(`No se puede interpretar delivery_time del producto ${productId}.`);
  }
  return {
    lead_time_min_days: matches[0],
    lead_time_max_days: matches[1] ?? matches[0],
    lead_time_basis: /habiles|hábiles/iu.test(text) ? "business_days" : "calendar_days",
    lead_time_note: text,
  };
}

function compatibilityMillimeters(micrometers) {
  return micrometers === null || micrometers % 1000 !== 0 ? null : micrometers / 1000;
}

function extension(name, mimeType) {
  const candidate = String(name).split(".").pop()?.toLowerCase();
  if (candidate && /^[a-z0-9]{1,8}$/u.test(candidate)) return candidate;
  const byMime = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
  return byMime[mimeType] ?? "bin";
}

function checksum(value, name) {
  const normalized = asNonEmptyString(value, name).toLowerCase();
  if (!/^[a-f0-9]{64}$/u.test(normalized)) throw new TypeError(`${name} no es SHA-256 valido.`);
  return normalized;
}

function mediaOwnerId(entry, productIds, bannerIds) {
  if (entry.bucket_id === "products") {
    const id = productIds.get(entry.product_legacy_id);
    if (!id) throw new Error(`Media de producto inexistente: ${entry.product_legacy_id}.`);
    return { ownerType: "product", ownerId: id };
  }
  if (entry.bucket_id === "banners") {
    const id = bannerIds.get(entry.banner_legacy_id);
    if (!id) throw new Error(`Media de banner inexistente: ${entry.banner_legacy_id}.`);
    return { ownerType: "banner", ownerId: id };
  }
  throw new Error(`Bucket no permitido: ${entry.bucket_id}.`);
}

/**
 * Converts a validated Supabase snapshot into deterministic Turso rows and an
 * explicit R2 mapping. It does not connect to or write any remote service.
 */
export function buildCatalogImport(
  snapshot,
  mediaManifest,
  {
    bucketScope = "staging-private",
    sourcePrefix = "migration-20260908",
    nowIso = new Date().toISOString(),
  } = {},
) {
  const categories = asArray(snapshot.categories, "categories");
  const products = asArray(snapshot.products, "products");
  const banners = asArray(snapshot.banners, "banners");
  const exchangeRates = asArray(snapshot.exchangeRates, "exchange-rate");
  const mediaObjects = asArray(mediaManifest.objects ?? mediaManifest, "media-manifest.objects");
  if (!/staging/i.test(bucketScope) || /prod/i.test(bucketScope)) {
    throw new Error("La importacion solo puede apuntar a un scope de staging.");
  }
  if (!/^migration-[0-9]{8}$/u.test(sourcePrefix)) {
    throw new Error("sourcePrefix debe tener formato migration-YYYYMMDD.");
  }
  const capturedAt = timestamp(snapshot.captured_at_utc, nowIso, "captured_at_utc");

  const categoryIds = new Map();
  const categorySlugs = new Set();
  const categoryRows = categories.map((category) => {
    const legacyId = asInteger(category.id, "category.id", 1);
    const id = stableUuid("category", legacyId);
    if (categoryIds.has(legacyId)) throw new Error(`Categoria legacy repetida: ${legacyId}.`);
    const slug = asNonEmptyString(category.slug, `category ${legacyId}.slug`);
    if (categorySlugs.has(slug)) throw new Error(`Slug de categoria repetido: ${slug}.`);
    categoryIds.set(legacyId, id);
    categorySlugs.add(slug);
    const createdAt = timestamp(category.created_at, capturedAt, `category ${legacyId}`);
    return {
      id,
      legacy_id: legacyId,
      name: asNonEmptyString(category.name, `category ${legacyId}.name`),
      slug,
      is_active: 1,
      revision: 1,
      created_at: createdAt,
      updated_at: createdAt,
    };
  });

  const productIds = new Map();
  const productSlugs = new Set();
  const productRows = [];
  const variantRows = [];
  const keywordRows = [];
  const discountRows = [];
  const keywordCollisions = [];
  for (const product of products) {
    const legacyId = asInteger(product.id, "product.id", 1);
    if (productIds.has(legacyId)) throw new Error(`Producto legacy repetido: ${legacyId}.`);
    const slug = asNonEmptyString(product.slug, `product ${legacyId}.slug`);
    if (productSlugs.has(slug)) throw new Error(`Slug de producto repetido: ${slug}.`);
    const categoryId = categoryIds.get(product.category_id);
    if (!categoryId) throw new Error(`Producto ${legacyId} referencia categoria inexistente.`);
    const id = stableUuid("product", legacyId);
    productIds.set(legacyId, id);
    productSlugs.add(slug);
    const createdAt = timestamp(product.created_at, capturedAt, `product ${legacyId}`);
    const updatedAt = timestamp(product.updated_at, createdAt, `product ${legacyId}`);
    const delivery = deliveryTime(product.delivery_time, legacyId);
    productRows.push({
      id,
      legacy_id: legacyId,
      category_id: categoryId,
      name: asNonEmptyString(product.name, `product ${legacyId}.name`),
      slug,
      description: product.description === null ? null : String(product.description ?? "").trim(),
      base_price_minor_usd: usdToMinor(product.base_price),
      ...delivery,
      is_active: 1,
      is_web_visible: 0,
      web_available_quantity:
        product.stock_quantity === null || product.stock_quantity === undefined
          ? null
          : asInteger(product.stock_quantity, `product ${legacyId}.stock_quantity`),
      revision: 1,
      created_at: createdAt,
      updated_at: updatedAt,
    });

    for (const [index, variant] of (product.sizes ?? []).entries()) {
      const variantId = stableUuid("variant", `${legacyId}:${index + 1}`);
      const thicknessMicrometers =
        variant.acrylicThicknessCm === null || variant.acrylicThicknessCm === undefined
          ? null
          : legacyCentimetersToMicrometers(variant.acrylicThicknessCm);
      variantRows.push({
        id: variantId,
        product_id: id,
        sort_order: index + 1,
        name: asNonEmptyString(variant.name, `variant ${legacyId}/${index + 1}.name`),
        price_minor_usd: usdToMinor(variant.price),
        measurements_text: variant.measurements?.trim() || null,
        acrylic_thickness_mm: compatibilityMillimeters(thicknessMicrometers),
        acrylic_thickness_micrometers: thicknessMicrometers,
        acrylic_color: variant.acrylicColor?.trim() || null,
        is_active: 1,
      });
    }

    const normalizedKeywords = new Set();
    for (const [index, keyword] of (product.keywords ?? []).entries()) {
      const value = asNonEmptyString(keyword, `product ${legacyId}.keywords[${index}]`);
      const normalizedValue = normalizeKeyword(value);
      if (normalizedKeywords.has(normalizedValue)) {
        const retained = keywordRows.find(
          (keyword) => keyword.product_id === id && keyword.normalized_value === normalizedValue,
        );
        keywordCollisions.push({
          product_legacy_id: legacyId,
          product_slug: product.slug,
          normalized_value: normalizedValue,
          retained_value: retained?.value ?? null,
          retained_sort_order: retained?.sort_order ?? null,
          skipped_value: value,
          skipped_sort_order: index + 1,
        });
        continue;
      }
      normalizedKeywords.add(normalizedValue);
      keywordRows.push({
        product_id: id,
        sort_order: index + 1,
        value,
        normalized_value: normalizedValue,
      });
    }

    for (const [index, discount] of (product.discount_tiers ?? []).entries()) {
      const minimumQuantity = asInteger(discount.threshold, `discount ${legacyId}/${index + 1}`, 1);
      discountRows.push({
        id: stableUuid("discount", `${legacyId}:${index + 1}`),
        product_id: id,
        sort_order: index + 1,
        minimum_quantity: minimumQuantity,
        amount_off_minor_usd: usdToMinor(discount.amountOffUsd),
        is_active: 1,
      });
    }
  }

  const bannerIds = new Map();
  const bannerRows = banners.map((banner) => {
    const legacyId = asInteger(banner.id, "banner.id", 1);
    const id = stableUuid("banner", legacyId);
    if (bannerIds.has(legacyId)) throw new Error(`Banner legacy repetido: ${legacyId}.`);
    bannerIds.set(legacyId, id);
    const createdAt = timestamp(banner.created_at, capturedAt, `banner ${legacyId}`);
    return {
      id,
      title: "Banner principal",
      subtitle: null,
      product_id:
        banner.product_id === null
          ? null
          : (() => {
              const productId = productIds.get(banner.product_id);
              if (!productId)
                throw new Error(`Banner ${legacyId} referencia producto inexistente.`);
              return productId;
            })(),
      media_id: null,
      link_url: null,
      position: asInteger(banner.position, `banner ${legacyId}.position`),
      is_active: 1,
      revision: 1,
      created_at: createdAt,
      updated_at: createdAt,
      created_by: "migration:supabase",
      updated_by: "migration:supabase",
      deleted_at: null,
      legacy_id: legacyId,
    };
  });

  const mediaRows = [];
  const productMediaRows = [];
  const mediaMapping = [];
  for (const entry of mediaObjects) {
    const { ownerType, ownerId } = mediaOwnerId(entry, productIds, bannerIds);
    const sizeBytes = asInteger(entry.size_bytes, `media ${entry.name}`, 1);
    const width = asInteger(entry.width, `media ${entry.name}.width`, 1);
    const height = asInteger(entry.height, `media ${entry.name}.height`, 1);
    const mediaId = stableUuid("media", `${entry.bucket_id}:${entry.name}`);
    const mimeType = asNonEmptyString(
      entry.mime_type ?? entry.expected_mime_type,
      `media ${entry.name}.mime_type`,
    );
    const r2Key = `${entry.bucket_id}/${sourcePrefix}/${ownerId}/${mediaId}.${extension(entry.name, mimeType)}`;
    const createdAt = capturedAt;
    mediaRows.push({
      id: mediaId,
      r2_key: r2Key,
      bucket_scope: bucketScope,
      mime_type: mimeType,
      size_bytes: sizeBytes,
      width,
      height,
      checksum_sha256: checksum(entry.checksum_sha256, `media ${entry.name}.checksum_sha256`),
      original_filename: String(entry.name).split("/").pop() ?? entry.name,
      status: "ready",
      created_by: "migration:supabase",
      created_at: createdAt,
      updated_at: createdAt,
      deleted_at: null,
    });
    mediaMapping.push({
      bucket_id: entry.bucket_id,
      name: entry.name,
      r2_key: r2Key,
      checksum_sha256: mediaRows.at(-1).checksum_sha256,
      size_bytes: sizeBytes,
      mime_type: mimeType,
      width,
      height,
      media_id: mediaId,
      relative_local_path: entry.relative_local_path,
    });
    if (ownerType === "product") {
      const sortOrder = asInteger(entry.sort_order, `media ${entry.name}.sort_order`);
      const product = productRows.find((candidate) => candidate.id === ownerId);
      productMediaRows.push({
        product_id: ownerId,
        media_id: mediaId,
        sort_order: sortOrder,
        is_cover: sortOrder === 0 ? 1 : 0,
        alt_text: `${product?.name ?? "Producto"} — imagen ${sortOrder + 1}`,
      });
    } else {
      const banner = bannerRows.find((candidate) => candidate.id === ownerId);
      if (banner) banner.media_id = mediaId;
    }
  }

  if (mediaRows.filter((row) => row.r2_key.startsWith("banners/")).length !== banners.length) {
    throw new Error("Cada banner debe tener exactamente una imagen migrada.");
  }
  if (bannerRows.some((banner) => banner.media_id === null)) {
    throw new Error("Hay un banner sin media enlazada.");
  }
  if (exchangeRates.length !== 1) throw new Error("El snapshot debe contener una sola tasa.");
  const exchange = exchangeRates[0];
  const exchangeRateRow = {
    id: stableUuid("exchange-rate", exchange.key ?? "default"),
    ves_minor_per_usd: usdToMinor(exchange.usd_to_bs),
    source: "supabase:exchange_rate",
    effective_at: timestamp(exchange.updated_at, capturedAt, "exchange_rate.updated_at"),
    revision: 1,
    created_at: capturedAt,
    created_by: "migration:supabase",
    is_current: 1,
  };

  return {
    source: { provider: "supabase", captured_at_utc: capturedAt },
    target: { bucket_scope: bucketScope, source_prefix: sourcePrefix },
    categories: categoryRows,
    products: productRows,
    variants: variantRows,
    keywords: keywordRows,
    discounts: discountRows,
    media: mediaRows,
    product_media: productMediaRows,
    banners: bannerRows,
    exchange_rate: exchangeRateRow,
    warnings: { keyword_collisions: keywordCollisions },
    media_mapping: mediaMapping.sort((left, right) =>
      `${left.bucket_id}/${left.name}`.localeCompare(`${right.bucket_id}/${right.name}`),
    ),
    counts: {
      categories: categoryRows.length,
      products: productRows.length,
      variants: variantRows.length,
      keywords: keywordRows.length,
      keywords_source: products.reduce(
        (total, product) => total + (product.keywords?.length ?? 0),
        0,
      ),
      keyword_collisions: keywordCollisions.length,
      discounts: discountRows.length,
      product_media: productMediaRows.length,
      banners: bannerRows.length,
      banner_media: mediaRows.filter((row) => row.r2_key.startsWith("banners/")).length,
      media: mediaRows.length,
      media_bytes: mediaRows.reduce((total, row) => total + row.size_bytes, 0),
    },
  };
}
