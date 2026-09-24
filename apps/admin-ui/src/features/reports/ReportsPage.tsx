import { useEffect, useMemo, useState } from "react";

import type {
  CustomersReportResponse,
  PaymentsReportResponse,
  ProductsReportResponse,
  ReportKind,
  ReportQuery,
  ReportResponse,
  SalesReportResponse,
  PaymentMethod,
} from "@publiex/api-contract";
import { Badge, Button, Input, Select, Tabs } from "@publiex/ui";
import { BarChart3, Boxes, CreditCard, Download, FileText, Receipt, Users } from "lucide-react";

import { useCurrency } from "../../app/currency-utils";
import {
  addBusinessMonths,
  businessDateIso,
  endOfBusinessMonth,
  startOfBusinessMonth,
  startOfBusinessWeek,
  startOfBusinessYear,
} from "../../app/business-date";
import { useReport } from "./reports-state";
import { downloadReportCsv, type ReportMoneyFormatter } from "./reports-export";
import { getPaymentMethodSettings } from "../settings/settings-api";

import "./reports.css";

const REPORT_TABS = [
  { id: "sales", label: "Ventas" },
  { id: "products", label: "Productos" },
  { id: "customers", label: "Clientes" },
  { id: "payments", label: "Pagos" },
] as const;

const PRESETS = [
  { id: "today", label: "Hoy" },
  { id: "week", label: "Esta semana" },
  { id: "month", label: "Este mes" },
  { id: "recent_months", label: "Últimos meses" },
  { id: "year", label: "Este año" },
  { id: "custom", label: "Rango personalizado" },
] as const;

type Preset = (typeof PRESETS)[number]["id"];

const REPORT_META: Record<ReportKind, { label: string; icon: typeof BarChart3 }> = {
  sales: { label: "Ventas", icon: BarChart3 },
  products: { label: "Productos", icon: Boxes },
  customers: { label: "Clientes", icon: Users },
  payments: { label: "Pagos", icon: CreditCard },
};

function initialRange(preset: Preset): { from: string; to: string } {
  const today = new Date();
  if (preset === "today") return { from: businessDateIso(today), to: businessDateIso(today) };
  if (preset === "week") return { from: startOfBusinessWeek(today), to: businessDateIso(today) };
  if (preset === "recent_months") {
    return { from: startOfBusinessMonth(addBusinessMonths(today, -2)), to: businessDateIso(today) };
  }
  if (preset === "year") {
    return { from: startOfBusinessYear(today), to: businessDateIso(today) };
  }
  return { from: startOfBusinessMonth(today), to: endOfBusinessMonth(today) };
}

function formatMinor(formatMoney: (value: number) => string, value: number): string {
  return formatMoney(value / 100);
}

function formatDate(value: string | null): string {
  if (!value) return "Sin compras";
  return new Intl.DateTimeFormat("es-VE", { dateStyle: "medium" }).format(
    new Date(`${value}T00:00:00.000Z`),
  );
}

function formatPaymentMinor(value: number, currency: "USD" | "VES"): string {
  return new Intl.NumberFormat(currency === "USD" ? "en-US" : "es-VE", {
    style: "currency",
    currency: currency === "USD" ? "USD" : "VES",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

export function ReportsPage() {
  const [kind, setKind] = useState<ReportKind>("sales");
  const [preset, setPreset] = useState<Preset>("month");
  const [range, setRange] = useState(() => initialRange("month"));
  const [categoryId, setCategoryId] = useState("");
  const [compareValue, setCompareValue] = useState("");
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [paymentMethodCodes, setPaymentMethodCodes] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    void getPaymentMethodSettings()
      .then(({ methods }) => {
        if (!cancelled) {
          setPaymentMethods(
            methods.map((method) => ({
              code: method.code,
              label: method.label,
              currency: method.currency,
              is_active: method.is_active,
              display_order: method.display_order,
            })),
          );
        }
      })
      .catch(() => {
        if (!cancelled) setPaymentMethods([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const query = useMemo<ReportQuery>(() => {
    const compare =
      kind === "sales"
        ? compareValue
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean)
        : [];
    return {
      report: kind,
      from: range.from,
      to: range.to,
      ...(categoryId.trim() && kind === "products" ? { category_id: categoryId.trim() } : {}),
      ...(compare.length ? { compare } : {}),
      ...(kind === "payments" && paymentMethodCodes.length
        ? { payment_method_codes: paymentMethodCodes }
        : {}),
    };
  }, [categoryId, compareValue, kind, paymentMethodCodes, range.from, range.to]);
  const report = useReport(query);

  function applyPreset(nextPreset: Preset) {
    setPreset(nextPreset);
    if (nextPreset !== "custom") setRange(initialRange(nextPreset));
  }

  return (
    <div className="page reports-page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Informes</h1>
          <p>Ventas, productos, clientes y pagos con datos del período seleccionado</p>
        </div>
      </header>

      <section className="page__panel reports-filters" aria-label="Filtros del informe">
        <div className="reports-filters__row">
          <Select
            label="Período"
            value={preset}
            onChange={(event) => applyPreset(event.target.value as Preset)}
          >
            {PRESETS.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </Select>
          <Input
            label="Desde"
            type="date"
            value={range.from}
            onChange={(event) => {
              setPreset("custom");
              setRange((current) => ({ ...current, from: event.target.value }));
            }}
          />
          <Input
            label="Hasta"
            type="date"
            value={range.to}
            onChange={(event) => {
              setPreset("custom");
              setRange((current) => ({ ...current, to: event.target.value }));
            }}
          />
          {kind === "products" ? (
            <Input
              label="Categoría (ID opcional)"
              value={categoryId}
              placeholder="Todas"
              onChange={(event) => setCategoryId(event.target.value)}
            />
          ) : null}
          {kind === "sales" ? (
            <Input
              label="Comparar meses (opcional)"
              value={compareValue}
              placeholder="2026-01,2026-02"
              hint="Hasta 3 meses, separados por coma"
              onChange={(event) => setCompareValue(event.target.value)}
            />
          ) : null}
          {kind === "payments" ? (
            <fieldset className="reports-payment-filter">
              <legend>Métodos de pago</legend>
              <div className="reports-payment-filter__options">
                {paymentMethods.length === 0 ? (
                  <span className="reports-payment-filter__empty">No hay métodos disponibles.</span>
                ) : (
                  paymentMethods.map((method) => {
                    const selected = paymentMethodCodes.includes(method.code);
                    return (
                      <button
                        type="button"
                        className={`reports-payment-filter__option${selected ? " reports-payment-filter__option--selected" : ""}`}
                        aria-pressed={selected}
                        key={method.code}
                        onClick={() =>
                          setPaymentMethodCodes((current) =>
                            selected
                              ? current.filter((code) => code !== method.code)
                              : [...current, method.code],
                          )
                        }
                      >
                        <span>{method.label}</span>
                        <small>{method.currency === "VES" ? "Bs." : "USD"}</small>
                      </button>
                    );
                  })
                )}
              </div>
              {paymentMethodCodes.length > 0 ? (
                <button
                  type="button"
                  className="reports-payment-filter__clear"
                  onClick={() => setPaymentMethodCodes([])}
                >
                  Mostrar todos
                </button>
              ) : null}
            </fieldset>
          ) : null}
        </div>
      </section>

      {report.status === "loading" ? (
        <p className="reports-status" role="status">
          Cargando informe…
        </p>
      ) : report.status === "error" ? (
        <div className="reports-status reports-status--error" role="alert">
          <p>No se pudo cargar el informe.</p>
          <Button variant="secondary" onClick={report.retry}>
            Reintentar
          </Button>
        </div>
      ) : (
        <ReportsView report={report.data} kind={kind} onKindChange={setKind} />
      )}
    </div>
  );
}

export function ReportsView({
  report,
  kind,
  onKindChange,
}: {
  readonly report: ReportResponse;
  readonly kind: ReportKind;
  readonly onKindChange: (kind: ReportKind) => void;
}) {
  const { formatMoney } = useCurrency();
  const meta = REPORT_META[kind];
  const Icon = meta.icon;
  const formatReportMoney: ReportMoneyFormatter = (minor, currency) =>
    currency ? formatPaymentMinor(minor, currency) : formatMinor(formatMoney, minor);
  const [exportState, setExportState] = useState<
    | { status: "idle" }
    | { status: "loading"; format: "pdf" | "xlsx" }
    | { status: "error"; message: string }
  >({ status: "idle" });

  const runExport = async (format: "pdf" | "xlsx") => {
    setExportState({ status: "loading", format });
    try {
      if (format === "pdf") {
        const { downloadReportPdf } = await import("./reports-pdf");
        downloadReportPdf(report, formatReportMoney);
      } else {
        const { downloadReportXlsx } = await import("./reports-xlsx");
        downloadReportXlsx(report, formatReportMoney);
      }
      setExportState({ status: "idle" });
    } catch (error) {
      setExportState({
        status: "error",
        message:
          error instanceof Error && error.message.trim()
            ? error.message
            : format === "pdf"
              ? "No se pudo exportar el PDF."
              : "No se pudo exportar el Excel.",
      });
    }
  };

  return (
    <>
      <Tabs
        tabs={REPORT_TABS}
        value={kind}
        onChange={(value) => onKindChange(value as ReportKind)}
        aria-label="Categoría de informe"
      />
      <section className="page__panel reports-preview" aria-label={`Vista previa de ${meta.label}`}>
        <div className="reports-preview__head">
          <div className="reports-preview__title">
            <span className="reports-preview__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <div>
              <h2>Informe de {meta.label.toLowerCase()}</h2>
              <p>{report.period.label}</p>
            </div>
          </div>
          <Badge tone="neutral">
            {report.period.from} → {report.period.to}
          </Badge>
        </div>

        {report.report === "sales" ? (
          <SalesPreview report={report} formatMoney={formatMoney} />
        ) : report.report === "products" ? (
          <ProductsPreview report={report} formatMoney={formatMoney} />
        ) : report.report === "customers" ? (
          <CustomersPreview report={report} formatMoney={formatMoney} />
        ) : (
          <PaymentsPreview report={report} />
        )}

        <div className="reports-export" aria-label="Exportación del informe">
          <span>
            {exportState.status === "loading"
              ? exportState.format === "pdf"
                ? "Preparando PDF…"
                : "Preparando Excel…"
              : exportState.status === "error"
                ? exportState.message
                : "Vista previa lista"}
          </span>
          <div className="reports-export__actions">
            <Button
              size="sm"
              variant="secondary"
              disabled={exportState.status === "loading"}
              onClick={() => void runExport("pdf")}
              title="Descarga el informe visible como PDF"
            >
              <Download size={14} aria-hidden="true" />
              Exportar PDF
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={exportState.status === "loading"}
              onClick={() => void runExport("xlsx")}
              title="Descarga los datos visibles en formato Excel"
            >
              <FileText size={14} aria-hidden="true" />
              Exportar Excel
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={exportState.status === "loading"}
              onClick={() => downloadReportCsv(report, formatReportMoney)}
              title="Descarga los datos visibles en CSV"
            >
              <Receipt size={14} aria-hidden="true" />
              Exportar CSV
            </Button>
          </div>
        </div>
      </section>
    </>
  );
}

function Kpi({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <article className={`reports-kpi ${tone}`.trim()}>
      <span>{label}</span>
      <strong>{value}</strong>
    </article>
  );
}

function SalesPreview({
  report,
  formatMoney,
}: {
  report: SalesReportResponse;
  formatMoney: (value: number) => string;
}) {
  const max = Math.max(1, ...report.series.map((point) => point.value_minor));
  return (
    <>
      <div className="reports-kpi-grid">
        <Kpi label="Total vendido" value={formatMinor(formatMoney, report.kpis.total_sold_minor)} />
        <Kpi
          label="Total cobrado"
          value={formatMinor(formatMoney, report.kpis.total_collected_minor)}
          tone="reports-kpi--positive"
        />
        <Kpi
          label="Total pendiente"
          value={formatMinor(formatMoney, report.kpis.total_pending_minor)}
          tone="reports-kpi--warning"
        />
        <Kpi label="Pedidos" value={String(report.kpis.order_count)} />
      </div>
      <div className="reports-chart" aria-label="Ventas por día">
        <div className="reports-chart__head">
          <h3>Ventas del período</h3>
          <span>{report.series.length} días con ventas</span>
        </div>
        {report.series.length === 0 ? (
          <p className="reports-empty">No hay ventas en este período.</p>
        ) : (
          <div className="reports-chart__bars">
            {report.series.map((point) => (
              <div key={point.key} className="reports-chart__bar-wrap">
                <span
                  className="reports-chart__bar"
                  style={{ height: `${Math.max(8, (point.value_minor / max) * 100)}%` }}
                  title={`${point.label}: ${formatMinor(formatMoney, point.value_minor)}`}
                />
                <small>{point.label}</small>
              </div>
            ))}
          </div>
        )}
      </div>
      {report.comparisons.length ? (
        <div className="reports-comparisons">
          <h3>Comparación mensual</h3>
          <div className="reports-comparisons__grid">
            {report.comparisons.map((comparison) => (
              <div key={comparison.key}>
                <span>{comparison.label}</span>
                <strong>{formatMinor(formatMoney, comparison.total_sold_minor)}</strong>
                <small className={comparison.difference_minor >= 0 ? "is-positive" : "is-negative"}>
                  {comparison.difference_minor >= 0 ? "+" : ""}
                  {formatMinor(formatMoney, comparison.difference_minor)} frente al período
                </small>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      <SalesTable report={report} formatMoney={formatMoney} />
    </>
  );
}

function SalesTable({
  report,
  formatMoney,
}: {
  report: SalesReportResponse;
  formatMoney: (value: number) => string;
}) {
  return (
    <div className="reports-table-wrap">
      <table className="reports-table">
        <caption>Detalle diario de ventas</caption>
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Vendido</th>
            <th>Cobrado</th>
            <th>Pendiente</th>
            <th>Pedidos</th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              <td data-label="Vendido">{formatMinor(formatMoney, row.sold_minor)}</td>
              <td data-label="Cobrado">{formatMinor(formatMoney, row.collected_minor)}</td>
              <td data-label="Pendiente">{formatMinor(formatMoney, row.pending_minor)}</td>
              <td data-label="Pedidos">{row.order_count}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {report.rows.length === 0 ? (
        <p className="reports-empty">No hay detalle para mostrar.</p>
      ) : null}
    </div>
  );
}

function ProductsPreview({
  report,
  formatMoney,
}: {
  report: ProductsReportResponse;
  formatMoney: (value: number) => string;
}) {
  return (
    <>
      <div className="reports-kpi-grid">
        <Kpi label="Productos vendidos" value={String(report.kpis.product_count)} />
        <Kpi label="Unidades" value={String(report.kpis.unit_count)} />
        <Kpi label="Facturación" value={formatMinor(formatMoney, report.kpis.revenue_minor)} />
      </div>
      <div className="reports-table-wrap">
        <table className="reports-table">
          <caption>Ventas por producto</caption>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Categoría</th>
              <th>Unidades</th>
              <th>Facturación</th>
              <th>Descuentos usados</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr key={`${row.product_id ?? "custom"}-${row.product_name}`}>
                <th scope="row">{row.product_name}</th>
                <td data-label="Categoría">{row.category_name}</td>
                <td data-label="Unidades">{row.unit_count}</td>
                <td data-label="Facturación">{formatMinor(formatMoney, row.revenue_minor)}</td>
                <td data-label="Descuentos usados">{row.quantity_discount_uses}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {report.rows.length === 0 ? (
          <p className="reports-empty">No hay productos vendidos.</p>
        ) : null}
      </div>
    </>
  );
}

function CustomersPreview({
  report,
  formatMoney,
}: {
  report: CustomersReportResponse;
  formatMoney: (value: number) => string;
}) {
  return (
    <>
      <div className="reports-kpi-grid">
        <Kpi label="Clientes" value={String(report.kpis.customer_count)} />
        <Kpi label="Nuevos" value={String(report.kpis.new_customer_count)} />
        <Kpi
          label="Inactivos"
          value={String(report.kpis.inactive_customer_count)}
          tone="reports-kpi--warning"
        />
        <Kpi label="Saldo pendiente" value={formatMinor(formatMoney, report.kpis.balance_minor)} />
      </div>
      <div className="reports-table-wrap">
        <table className="reports-table">
          <caption>Ranking de clientes</caption>
          <thead>
            <tr>
              <th>Cliente</th>
              <th>Gastado</th>
              <th>Pedidos</th>
              <th>Unidades</th>
              <th>Saldo</th>
              <th>Última compra</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr key={row.customer_id}>
                <th scope="row">
                  <span className="reports-cell-stack">
                    <strong>{row.customer_name}</strong>
                    <span>
                      {row.is_new ? <Badge tone="success">Nuevo</Badge> : null}
                      {row.is_inactive ? <Badge tone="warning">Inactivo</Badge> : null}
                    </span>
                  </span>
                </th>
                <td data-label="Gastado">{formatMinor(formatMoney, row.spent_minor)}</td>
                <td data-label="Pedidos">{row.order_count}</td>
                <td data-label="Unidades">{row.unit_count}</td>
                <td data-label="Saldo">{formatMinor(formatMoney, row.balance_minor)}</td>
                <td data-label="Última compra">{formatDate(row.last_order_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {report.rows.length === 0 ? (
          <p className="reports-empty">No hay clientes en el período.</p>
        ) : null}
      </div>
    </>
  );
}

function PaymentsPreview({ report }: { report: PaymentsReportResponse }) {
  return (
    <>
      <div className="reports-kpi-grid">
        <Kpi label="Pagos registrados" value={String(report.kpis.payment_count)} />
        <Kpi label="Total USD" value={formatPaymentMinor(report.kpis.usd_minor, "USD")} />
        <Kpi label="Total BsF" value={formatPaymentMinor(report.kpis.ves_minor, "VES")} />
      </div>
      <div className="reports-table-wrap">
        <table className="reports-table">
          <caption>Pagos por método y moneda</caption>
          <thead>
            <tr>
              <th>Método</th>
              <th>Moneda</th>
              <th>Monto</th>
              <th>Cantidad</th>
            </tr>
          </thead>
          <tbody>
            {report.rows.map((row) => (
              <tr key={`${row.method_code ?? "other"}-${row.currency}`}>
                <th scope="row">{row.method_label}</th>
                <td data-label="Moneda">{row.currency === "USD" ? "USD" : "BsF"}</td>
                <td data-label="Monto">{formatPaymentMinor(row.amount_minor, row.currency)}</td>
                <td data-label="Cantidad">{row.payment_count}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {report.rows.length === 0 ? (
          <p className="reports-empty">No hay pagos en el período.</p>
        ) : null}
      </div>
    </>
  );
}
