export type ProductNavigationIntent = "create-product";

export interface ProductNavigationTarget {
  readonly module: string;
  readonly intent: ProductNavigationIntent | null;
}

/**
 * Keeps quick-menu intents explicit instead of treating "Nuevo producto" as
 * a module name that would only navigate to the list.
 */
export function resolveProductNavigation(module: string): ProductNavigationTarget {
  if (module === "Nuevo producto") {
    return { module: "Productos", intent: "create-product" };
  }
  return { module, intent: null };
}
