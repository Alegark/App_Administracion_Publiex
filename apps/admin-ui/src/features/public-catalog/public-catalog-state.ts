import type {
  CatalogProductDetail,
  CatalogProductVariant,
  CatalogQuantityDiscount,
} from "@publiex/api-contract";

export type PublicCatalogCurrency = "USD" | "VES";

export interface PublicCartItem {
  readonly key: string;
  readonly productId: string;
  readonly slug: string;
  readonly productName: string;
  readonly variantId: string | null;
  readonly variantName: string | null;
  readonly unitPriceMinorUsd: number;
  readonly quantityDiscounts: readonly CatalogQuantityDiscount[];
  readonly quantity: number;
}

export function publicCatalogSlug(pathname: string): string | null {
  const match = /^\/(?:catalog\/)?(?:producto|product)\/([^/]+)\/?$/.exec(pathname);
  if (!match?.[1]) return null;
  try {
    const slug = decodeURIComponent(match[1]);
    return slug.trim() || null;
  } catch {
    return null;
  }
}

export function publicCatalogPath(slug: string): string {
  return `/catalog/producto/${encodeURIComponent(slug)}`;
}

export function shouldHandleCatalogLinkClick(event: {
  readonly metaKey: boolean;
  readonly ctrlKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly button: number;
}): boolean {
  return !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0);
}

export function formatCatalogMoney(
  minorUsd: number,
  currency: PublicCatalogCurrency,
  vesMinorPerUsd: number | null,
): string {
  if (currency === "VES" && vesMinorPerUsd !== null) {
    const ves = (minorUsd * vesMinorPerUsd) / 10_000;
    return `${new Intl.NumberFormat("es-VE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(ves)} BsF`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(minorUsd / 100);
}

export function formatCatalogProductPrice(
  minorUsd: number,
  currency: PublicCatalogCurrency,
  vesMinorPerUsd: number | null,
): string {
  return minorUsd === 0 ? "Gratis" : formatCatalogMoney(minorUsd, currency, vesMinorPerUsd);
}

export function selectCatalogVariant(
  product: CatalogProductDetail,
  variantId: string | null,
): CatalogProductVariant | null {
  if (product.variants.length === 0) return null;
  return (
    product.variants.find((variant) => variant.id === variantId) ?? product.variants[0] ?? null
  );
}

export function activeCatalogDiscount(
  discounts: readonly CatalogQuantityDiscount[],
  quantity: number,
): CatalogQuantityDiscount | null {
  return (
    discounts
      .filter((discount) => discount.minimum_quantity <= quantity)
      .sort((left, right) => left.minimum_quantity - right.minimum_quantity)
      .at(-1) ?? null
  );
}

export function cartLineTotal(item: PublicCartItem): number {
  const discount = activeCatalogDiscount(item.quantityDiscounts, item.quantity);
  const unitPrice = Math.max(0, item.unitPriceMinorUsd - (discount?.amount_off_minor_usd ?? 0));
  return unitPrice * item.quantity;
}

export function cartTotal(items: readonly PublicCartItem[]): number {
  return items.reduce((total, item) => total + cartLineTotal(item), 0);
}

export function availabilityLabel(quantity: number | null): string {
  return quantity === null || quantity === 0 ? "Por encargo" : `${quantity} disponibles`;
}

export function leadTimeLabel(
  minDays: number | null,
  maxDays: number | null,
  basis: CatalogProductDetail["lead_time_basis"],
): string {
  if (minDays === null && maxDays === null) return "Tiempo de entrega por confirmar";
  const range =
    minDays !== null && maxDays !== null && minDays !== maxDays
      ? `${minDays}–${maxDays}`
      : String(minDays ?? maxDays);
  if (basis === "business_days") return `${range} días hábiles`;
  if (basis === "calendar_days") return `${range} días calendario`;
  return `${range} días`;
}

export function buildWhatsAppMessage(
  items: readonly PublicCartItem[],
  totalMinorUsd: number,
  currency: PublicCatalogCurrency,
  vesMinorPerUsd: number | null,
): string {
  const lines = items.map((item) => {
    const variant = item.variantName ? ` (${item.variantName})` : "";
    return `• ${item.productName}${variant} × ${item.quantity} — ${formatCatalogMoney(cartLineTotal(item), currency, vesMinorPerUsd)}`;
  });
  return [
    "Hola, quiero consultar este pedido de Publiex:",
    ...lines,
    `Total estimado: ${formatCatalogMoney(totalMinorUsd, currency, vesMinorPerUsd)}`,
  ].join("\n");
}

export function cartItemFromProduct(
  product: CatalogProductDetail,
  variantId: string | null,
  quantity: number,
): PublicCartItem {
  const variant = selectCatalogVariant(product, variantId);
  const resolvedVariantId = variant?.id ?? null;
  return {
    key: `${product.id}:${resolvedVariantId ?? "base"}`,
    productId: product.id,
    slug: product.slug,
    productName: product.name,
    variantId: resolvedVariantId,
    variantName: variant?.name ?? null,
    unitPriceMinorUsd: variant?.price_minor_usd ?? product.base_price_minor_usd,
    quantityDiscounts: product.quantity_discounts,
    quantity: Math.max(1, Math.min(99, Math.trunc(quantity))),
  };
}
