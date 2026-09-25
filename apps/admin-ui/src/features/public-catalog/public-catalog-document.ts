import type { CatalogProductDetail, CatalogProductSummary } from "@publiex/api-contract";

import { publicCatalogPath } from "./public-catalog-state";

const SITE_NAME = "Publiex Maracaibo";
const LISTING_PATH = "/catalog";
const JSON_LD_ID = "publiex-catalog-jsonld";
const META_FLAG = "data-publiex-catalog";

export const CATALOG_LISTING_TITLE = `Catálogo de acrílico | ${SITE_NAME}`;
export const CATALOG_LISTING_DESCRIPTION =
  "Catálogo de soluciones en acrílico de Publiex Maracaibo. Consulta productos, presentaciones y disponibilidad.";

export interface CatalogDocumentHead {
  readonly title: string;
  readonly description: string;
  readonly canonical: string;
  readonly type: "website" | "product";
  readonly image: string | null;
  readonly jsonLd: unknown;
}

function absoluteUrl(origin: string, pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = origin.replace(/\/+$/, "");
  const path = pathOrUrl.startsWith("/") ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${path}`;
}

function usdPrice(minorUsd: number): string {
  return (minorUsd / 100).toFixed(2);
}

export function catalogListingDocument(
  products: readonly CatalogProductSummary[],
  origin: string,
): CatalogDocumentHead {
  const canonical = absoluteUrl(origin, LISTING_PATH);
  return {
    title: CATALOG_LISTING_TITLE,
    description: CATALOG_LISTING_DESCRIPTION,
    canonical,
    type: "website",
    image: null,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "ItemList",
      name: CATALOG_LISTING_TITLE,
      itemListElement: products.map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: absoluteUrl(origin, publicCatalogPath(product.slug)),
        name: product.name,
      })),
    },
  };
}

export function catalogProductDocument(
  product: CatalogProductDetail,
  origin: string,
): CatalogDocumentHead {
  const cover =
    product.images.find((image) => image.url && image.is_cover) ??
    product.images.find((image) => image.url);
  const image = cover?.url ? absoluteUrl(origin, cover.url) : null;
  const description =
    product.description?.trim() || `${product.name} de ${product.category_name} en ${SITE_NAME}.`;
  const availability =
    product.web_available_quantity === 0
      ? "https://schema.org/OutOfStock"
      : "https://schema.org/InStock";
  return {
    title: `${product.name} | ${SITE_NAME}`,
    description,
    canonical: absoluteUrl(origin, publicCatalogPath(product.slug)),
    type: "product",
    image,
    jsonLd: {
      "@context": "https://schema.org",
      "@type": "Product",
      name: product.name,
      description,
      category: product.category_name,
      sku: product.slug,
      ...(image ? { image } : {}),
      offers: {
        "@type": "Offer",
        priceCurrency: "USD",
        price: usdPrice(product.base_price_minor_usd),
        availability,
        url: absoluteUrl(origin, publicCatalogPath(product.slug)),
      },
    },
  };
}

function upsertMeta(attribute: "name" | "property", key: string, content: string): void {
  const selector = `meta[${attribute}="${key}"][${META_FLAG}]`;
  const existing = document.head.querySelector(selector);
  const element = existing instanceof HTMLMetaElement ? existing : document.createElement("meta");
  element.setAttribute(attribute, key);
  element.setAttribute("content", content);
  element.setAttribute(META_FLAG, "");
  if (!existing) document.head.append(element);
}

function removeMeta(attribute: "name" | "property", key: string): void {
  document.head.querySelector(`meta[${attribute}="${key}"][${META_FLAG}]`)?.remove();
}

export function applyCatalogDocument(head: CatalogDocumentHead): () => void {
  document.title = head.title;
  upsertMeta("name", "description", head.description);
  upsertMeta("property", "og:title", head.title);
  upsertMeta("property", "og:description", head.description);
  upsertMeta("property", "og:type", head.type);
  upsertMeta("property", "og:url", head.canonical);
  if (head.image) upsertMeta("property", "og:image", head.image);
  else removeMeta("property", "og:image");

  const canonicalSelector = `link[rel="canonical"][${META_FLAG}]`;
  const existingLink = document.head.querySelector(canonicalSelector);
  const link =
    existingLink instanceof HTMLLinkElement ? existingLink : document.createElement("link");
  link.rel = "canonical";
  link.href = head.canonical;
  link.setAttribute(META_FLAG, "");
  if (!existingLink) document.head.append(link);

  const existingScript = document.getElementById(JSON_LD_ID);
  const script =
    existingScript instanceof HTMLScriptElement ? existingScript : document.createElement("script");
  script.id = JSON_LD_ID;
  script.type = "application/ld+json";
  script.textContent = JSON.stringify(head.jsonLd);
  if (!existingScript) document.head.append(script);

  return () => {
    document.head.querySelectorAll(`[${META_FLAG}]`).forEach((node) => node.remove());
    document.getElementById(JSON_LD_ID)?.remove();
  };
}
