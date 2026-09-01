import type { Product, ProductSummary } from "@publiex/api-contract";

import { mutationErrorMessage } from "../../app/mutation-guard";
import { ProductUpdateError } from "./products-api";

export function availabilityLabel(quantity: number | null): string {
  if (quantity === null || quantity <= 0) {
    return "Por encargo";
  }
  return quantity === 1 ? "1 disponible" : `${quantity} disponibles`;
}

export function toProductSummary(product: Product): ProductSummary {
  return {
    id: product.id,
    category_id: product.category_id,
    name: product.name,
    slug: product.slug,
    base_price_minor_usd: product.base_price_minor_usd,
    is_active: product.is_active,
    is_web_visible: product.is_web_visible,
    web_available_quantity: product.web_available_quantity,
    revision: product.revision,
    created_at: product.created_at,
    updated_at: product.updated_at,
    variant_count: product.variants.length,
  };
}

export type PublishFailure = "conflict" | "error";

export function classifyPublishFailure(error: unknown): PublishFailure {
  return error instanceof ProductUpdateError && error.code === "REVISION_CONFLICT"
    ? "conflict"
    : "error";
}

export interface ProductPublishTone {
  tone: "success" | "warning" | "danger";
}

export interface PublishToggleDeps {
  update: (id: string, revision: number, patch: { is_web_visible: boolean }) => Promise<Product>;
  reload: () => Promise<unknown>;
  replace: (summary: ProductSummary) => void;
  notify: (message: string, tone: ProductPublishTone["tone"]) => void;
}

export async function toggleProductWebVisibility(
  product: ProductSummary,
  checked: boolean,
  deps: PublishToggleDeps,
): Promise<void> {
  try {
    const updated = await deps.update(product.id, product.revision, { is_web_visible: checked });
    deps.replace(toProductSummary(updated));
    deps.notify(
      checked
        ? `“${product.name}” ahora se muestra en la web.`
        : `“${product.name}” se ocultó de la web.`,
      "success",
    );
  } catch (error) {
    if (classifyPublishFailure(error) === "conflict") {
      deps.notify(
        `“${product.name}” cambió en el servidor mientras se actualizaba. Se recargó la lista.`,
        "warning",
      );
      await deps.reload();
    } else {
      deps.notify(
        mutationErrorMessage(error, `No se pudo actualizar la visibilidad de “${product.name}”.`),
        "danger",
      );
    }
  }
}
