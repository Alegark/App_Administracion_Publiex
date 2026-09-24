import type {
  CustomersReportResponse,
  PaymentsReportResponse,
  ProductsReportResponse,
  ReportResponse,
  SalesReportResponse,
} from "@publiex/api-contract";

export type ReportMoneyFormatter = (minor: number, currency?: "USD" | "VES") => string;
export type ReportCell = string | number;
export type ReportRow = readonly ReportCell[];

const REPORT_LABELS: Record<ReportResponse["report"], string> = {
  sales: "Ventas",
  products: "Productos",
  customers: "Clientes",
  payments: "Pagos",
};

function csvCell(value: string | number): string {
  const text = String(value);
  return /[";\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function row(values: ReportRow): string {
  return values.map(csvCell).join(";");
}

function money(minor: number, formatMoney: ReportMoneyFormatter, currency?: "USD" | "VES"): string {
  return formatMoney(minor, currency);
}

function metadata(report: ReportResponse): ReportRow[] {
  const paymentMethods = report.filters.payment_method_codes;
  return [
    ["Informe", REPORT_LABELS[report.report]],
    ["Desde", report.period.from],
    ["Hasta", report.period.to],
    ["Filtro de categoría", report.filters.category_id ?? "Todas"],
    ...(paymentMethods
      ? [["Filtro de métodos de pago", paymentMethods.length ? paymentMethods.join(", ") : "Todos"]]
      : []),
    [],
  ];
}

function salesRows(report: SalesReportResponse, formatMoney: ReportMoneyFormatter): ReportRow[] {
  const rows = [
    ["Indicador", "Valor"],
    ["Total vendido", money(report.kpis.total_sold_minor, formatMoney)],
    ["Total cobrado", money(report.kpis.total_collected_minor, formatMoney)],
    ["Total pendiente", money(report.kpis.total_pending_minor, formatMoney)],
    ["Pedidos", report.kpis.order_count],
    [],
    ["Fecha", "Vendido", "Cobrado", "Pendiente", "Pedidos"],
    ...report.rows.map((item) => [
      item.key,
      money(item.sold_minor, formatMoney),
      money(item.collected_minor, formatMoney),
      money(item.pending_minor, formatMoney),
      item.order_count,
    ]),
  ];

  if (report.comparisons.length > 0) {
    rows.push([], ["Comparación", "Vendido", "Diferencia", "Diferencia (puntos base)"]);
    rows.push(
      ...report.comparisons.map((item) => [
        item.label,
        money(item.total_sold_minor, formatMoney),
        money(item.difference_minor, formatMoney),
        item.difference_percent_basis_points,
      ]),
    );
  }

  return rows;
}

function productsRows(
  report: ProductsReportResponse,
  formatMoney: ReportMoneyFormatter,
): ReportRow[] {
  return [
    ["Indicador", "Valor"],
    ["Productos vendidos", report.kpis.product_count],
    ["Unidades", report.kpis.unit_count],
    ["Facturación", money(report.kpis.revenue_minor, formatMoney)],
    [],
    ["Producto", "Categoría", "Unidades", "Facturación", "Descuentos usados"],
    ...report.rows.map((item) => [
      item.product_name,
      item.category_name,
      item.unit_count,
      money(item.revenue_minor, formatMoney),
      item.quantity_discount_uses,
    ]),
  ];
}

function customersRows(
  report: CustomersReportResponse,
  formatMoney: ReportMoneyFormatter,
): ReportRow[] {
  return [
    ["Indicador", "Valor"],
    ["Clientes", report.kpis.customer_count],
    ["Nuevos", report.kpis.new_customer_count],
    ["Inactivos", report.kpis.inactive_customer_count],
    ["Saldo pendiente", money(report.kpis.balance_minor, formatMoney)],
    [],
    ["Cliente", "Gastado", "Pedidos", "Unidades", "Saldo", "Última compra", "Estado"],
    ...report.rows.map((item) => [
      item.customer_name,
      money(item.spent_minor, formatMoney),
      item.order_count,
      item.unit_count,
      money(item.balance_minor, formatMoney),
      item.last_order_date ?? "Sin compras",
      [item.is_new ? "Nuevo" : "", item.is_inactive ? "Inactivo" : ""].filter(Boolean).join(", ") ||
        "Normal",
    ]),
  ];
}

function paymentsRows(
  report: PaymentsReportResponse,
  formatMoney: ReportMoneyFormatter,
): ReportRow[] {
  return [
    ["Indicador", "Valor"],
    ["Pagos registrados", report.kpis.payment_count],
    ["Total USD", money(report.kpis.usd_minor, formatMoney, "USD")],
    ["Total BsF", money(report.kpis.ves_minor, formatMoney, "VES")],
    [],
    ["Método", "Moneda", "Monto", "Cantidad"],
    ...report.rows.map((item) => [
      item.method_label,
      item.currency === "USD" ? "USD" : "BsF",
      money(item.amount_minor, formatMoney, item.currency),
      item.payment_count,
    ]),
  ];
}

/** Builds the shared, request-id-free table used by CSV and XLSX exports. */
export function buildReportRows(
  report: ReportResponse,
  formatMoney: ReportMoneyFormatter,
): readonly ReportRow[] {
  const body =
    report.report === "sales"
      ? salesRows(report, formatMoney)
      : report.report === "products"
        ? productsRows(report, formatMoney)
        : report.report === "customers"
          ? customersRows(report, formatMoney)
          : paymentsRows(report, formatMoney);
  return [...metadata(report), ...body];
}

/** Builds a semicolon-delimited UTF-8 CSV without exposing request IDs or credentials. */
export function buildReportCsv(report: ReportResponse, formatMoney: ReportMoneyFormatter): string {
  return `\uFEFF${buildReportRows(report, formatMoney)
    .map((values) => row(values))
    .join("\r\n")}\r\n`;
}

export function downloadReportCsv(report: ReportResponse, formatMoney: ReportMoneyFormatter): void {
  if (typeof document === "undefined" || typeof URL === "undefined") return;

  const blob = new Blob([buildReportCsv(report, formatMoney)], {
    type: "text/csv;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `informe-${report.report}-${report.period.from}-${report.period.to}.csv`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
