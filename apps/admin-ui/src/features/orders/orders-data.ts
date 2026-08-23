import type { OrderStatus, OrderSummary } from "@publiex/api-contract";

export type OrderFilter = OrderStatus | "all";

export const orderStatusLabel: Record<OrderStatus, string> = {
  pending: "Pendiente",
  done: "Hecho",
  delivered: "Entregado",
};

export const orderStatusTone = {
  pending: "warning",
  done: "info",
  delivered: "success",
} as const;

export function filterOrderSummaries(
  orders: readonly OrderSummary[],
  filter: OrderFilter,
): OrderSummary[] {
  return orders.filter((order) => filter === "all" || order.status === filter);
}

export function formatOrderMoney(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(minor / 100);
}

export function formatOrderPrice(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "—";
  if (minor === 0) return "Gratis";
  return formatOrderMoney(minor);
}

export function isValidOrderQuantity(value: string): boolean {
  if (!/^\d+$/.test(value.trim())) return false;
  const quantity = Number(value);
  return Number.isSafeInteger(quantity) && quantity >= 1;
}

export function formatOrderDate(value: string): string {
  return value;
}

// Compatibility shape for payment/receipt mock modules; OrdersPage never reads this.
export type OrderStatusLegacy = "pendiente" | "hecho" | "entregado";
export interface OrderRow {
  readonly id: string;
  readonly customer: string;
  readonly items: number;
  readonly total: string;
  readonly paid: string;
  readonly balance: string;
  readonly status: OrderStatusLegacy;
  readonly cut: boolean;
  readonly created: string;
  readonly lines: readonly {
    readonly name: string;
    readonly category: string;
    readonly quantity: number;
    readonly unitPrice: number;
  }[];
}

export const orders: readonly OrderRow[] = [];
