export type CustomerNavigationIntent = "create-customer";

export interface CustomerNavigationTarget {
  readonly module: string;
  readonly intent: CustomerNavigationIntent | null;
}

/**
 * Keeps the global customer-create action explicit so it can open the
 * existing modal instead of requiring a second click from the list page.
 */
export function resolveCustomerNavigation(module: string): CustomerNavigationTarget {
  if (module === "Nuevo cliente") {
    return { module: "Clientes", intent: "create-customer" };
  }
  return { module, intent: null };
}
