import type { ComponentType } from "react";
import { Boxes, FileText, Package, Users } from "lucide-react";

import type {
  CustomerSummary,
  OrderSummary,
  ProductSummary,
  QuoteSummary,
} from "@publiex/api-contract";

import type { ProductListResult } from "../features/products/products-api";

export type SearchModule = "Clientes" | "Pedidos" | "Cotizaciones" | "Productos";
type SearchIcon = ComponentType<{
  size?: number;
  strokeWidth?: number;
  "aria-hidden"?: boolean;
}>;

export interface SearchResult {
  readonly id: string;
  readonly module: SearchModule;
  readonly title: string;
  readonly context: string;
}

export interface SearchGroup {
  readonly label: string;
  readonly icon: SearchIcon;
  readonly results: readonly SearchResult[];
}

export type SearchState =
  | { readonly status: "idle"; readonly groups: readonly SearchGroup[] }
  | { readonly status: "loading"; readonly groups: readonly SearchGroup[] }
  | {
      readonly status: "ready";
      readonly groups: readonly SearchGroup[];
      readonly partial: boolean;
    }
  | { readonly status: "error"; readonly groups: readonly SearchGroup[] };

export const EMPTY_SEARCH_STATE: SearchState = { status: "idle", groups: [] };

function customerTitle(customer: CustomerSummary): string {
  return (
    customer.name?.trim() ||
    customer.trade_name?.trim() ||
    customer.legal_name?.trim() ||
    "Cliente sin nombre"
  );
}

export function customerResults(customers: readonly CustomerSummary[]): SearchResult[] {
  return customers.slice(0, 8).map((customer) => ({
    id: customer.id,
    module: "Clientes",
    title: customerTitle(customer),
    context: customer.phone || (customer.type === "empresa" ? "Empresa" : "Persona"),
  }));
}

export function productResults(products: readonly ProductSummary[]): SearchResult[] {
  return products.slice(0, 8).map((product) => ({
    id: product.id,
    module: "Productos",
    title: product.name,
    context: product.slug,
  }));
}

export function orderResults(orders: readonly OrderSummary[]): SearchResult[] {
  return orders.slice(0, 8).map((order) => ({
    id: order.id,
    module: "Pedidos",
    title: `#${order.document_number}`,
    context: `Pedido · ${order.status === "pending" ? "Pendiente" : order.status === "done" ? "Hecho" : "Entregado"}`,
  }));
}

export function quoteResults(quotes: readonly QuoteSummary[]): SearchResult[] {
  return quotes.slice(0, 8).map((quote) => ({
    id: quote.id,
    module: "Cotizaciones",
    title: `#${quote.document_number}`,
    context: `Cotización · ${quote.status === "open" ? "Abierta" : quote.status === "converted" ? "Convertida" : "Cerrada"}`,
  }));
}

export type SearchSettledResults = readonly [
  PromiseSettledResult<CustomerSummary[]>,
  PromiseSettledResult<ProductListResult>,
  PromiseSettledResult<OrderSummary[]>,
  PromiseSettledResult<QuoteSummary[]>,
];

export interface SearchBatch {
  readonly groups: readonly SearchGroup[];
  readonly failures: number;
  readonly allFailed: boolean;
}

export function buildSearchGroups(settled: SearchSettledResults): SearchBatch {
  const [customers, products, orders, quotes] = settled;
  const groups: SearchGroup[] = [];
  if (customers.status === "fulfilled" && customers.value.length > 0) {
    groups.push({ label: "Clientes", icon: Users, results: customerResults(customers.value) });
  }
  if (orders.status === "fulfilled" && orders.value.length > 0) {
    groups.push({ label: "Pedidos", icon: Package, results: orderResults(orders.value) });
  }
  if (quotes.status === "fulfilled" && quotes.value.length > 0) {
    groups.push({
      label: "Cotizaciones",
      icon: FileText,
      results: quoteResults(quotes.value),
    });
  }
  if (products.status === "fulfilled" && products.value.products.length > 0) {
    groups.push({
      label: "Productos",
      icon: Boxes,
      results: productResults(products.value.products),
    });
  }

  const failures = settled.filter((result) => result.status === "rejected").length;
  return { groups, failures, allFailed: failures === settled.length };
}
