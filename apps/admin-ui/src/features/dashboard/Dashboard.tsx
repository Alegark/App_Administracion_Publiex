import {
  Clock,
  CreditCard,
  FileCheck2,
  FileText,
  Package,
  PackagePlus,
  RefreshCw,
  Truck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type {
  DashboardActivity,
  DashboardAttentionItem,
  DashboardResponse,
} from "@publiex/api-contract";
import { Badge, Button } from "@publiex/ui";

import { useCurrency } from "../../app/currency-utils";
import { useDashboard } from "./dashboard-state";
import "./dashboard.css";

interface DashboardProps {
  onNavigate: (module: string) => void;
}

interface DashboardViewProps extends DashboardProps {
  dashboard: DashboardResponse;
}

const ATTENTION_ICONS: Record<DashboardAttentionItem["key"], LucideIcon> = {
  "done-undelivered": Package,
  "outstanding-balances": Users,
  "stale-quotes": FileText,
  "inactive-customers": Clock,
};

const ACTIVITY_ICONS: Record<DashboardActivity["kind"], LucideIcon> = {
  order_created: PackagePlus,
  order_status_changed: Truck,
  payment_recorded: CreditCard,
  quote_converted: FileCheck2,
};

const ATTENTION_TEXT: Record<DashboardAttentionItem["key"], (count: number) => string> = {
  "done-undelivered": (count) =>
    `${count} ${count === 1 ? "pedido hecho lleva" : "pedidos hechos llevan"} varios días sin entregar`,
  "outstanding-balances": (count) =>
    `${count} ${count === 1 ? "cliente tiene" : "clientes tienen"} saldo pendiente`,
  "stale-quotes": (count) =>
    `${count} ${count === 1 ? "cotización lleva" : "cotizaciones llevan"} +3 días abiertas`,
  "inactive-customers": (count) =>
    `${count} ${count === 1 ? "cliente lleva" : "clientes llevan"} +6 meses sin comprar`,
};

function documentLabel(documentNumber: string): string {
  return documentNumber.startsWith("#") ? documentNumber : `#${documentNumber}`;
}

function paidPercent(totalMinor: number, paidMinor: number): number {
  if (!Number.isSafeInteger(totalMinor) || totalMinor <= 0) return 100;
  return Math.min(100, Math.max(0, (paidMinor / totalMinor) * 100));
}

function activityText(activity: DashboardActivity, formatMinor: (value: number) => string): string {
  switch (activity.kind) {
    case "payment_recorded":
      return `Pago de ${formatMinor(activity.amount_minor ?? 0)} registrado`;
    case "quote_converted":
      return `Cotización ${documentLabel(activity.document_number)} convertida`;
    case "order_status_changed":
      return `Pedido ${documentLabel(activity.document_number)} actualizado`;
    case "order_created":
      return `Pedido ${documentLabel(activity.document_number)} creado`;
  }
}

function activityTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-VE", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatMinorWithCurrency(formatMoney: (value: number) => string, value: number): string {
  return formatMoney(value / 100);
}

function chartDayLabels(days: number): number[] {
  const labels = [1];
  for (let day = 7; day <= days; day += 7) labels.push(day);
  if (labels.at(-1) !== days) labels.push(days);
  return labels;
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const state = useDashboard();

  if (state.status === "loading") {
    return (
      <div className="dashboard">
        <p className="dashboard-state" role="status" aria-live="polite">
          <RefreshCw size={16} aria-hidden="true" /> Cargando resumen…
        </p>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="dashboard">
        <div className="dashboard-state dashboard-state--error" role="alert">
          <p>No se pudo cargar el resumen.</p>
          <Button size="sm" variant="secondary" onClick={state.retry}>
            <RefreshCw size={15} aria-hidden="true" /> Reintentar
          </Button>
        </div>
      </div>
    );
  }

  return <DashboardView dashboard={state.data} onNavigate={onNavigate} />;
}

export function DashboardView({ dashboard, onNavigate }: DashboardViewProps) {
  const { formatMoney } = useCurrency();
  const formatMinor = (value: number) => formatMinorWithCurrency(formatMoney, value);
  const max = dashboard.daily_sales.reduce(
    (highest, entry) => Math.max(highest, entry.sales_minor),
    0,
  );
  const chartLabels = chartDayLabels(dashboard.period.days);

  return (
    <div className="dashboard">
      <section className="metrics" aria-label="Resumen del mes">
        <div className="metrics__main">
          <span className="metrics__label">Ventas del mes</span>
          <strong className="metrics__value">{formatMinor(dashboard.metrics.sales_minor)}</strong>
          <span className="metrics__hint">{dashboard.period.label}</span>
        </div>
        <div className="metrics__secondary">
          <div>
            <span>Por cobrar</span>
            <strong>{formatMinor(dashboard.metrics.receivable_minor)}</strong>
          </div>
          <div>
            <span>Pedidos pendientes</span>
            <strong>{dashboard.metrics.pending_orders}</strong>
          </div>
          <div>
            <span>Hechos por entregar</span>
            <strong>{dashboard.metrics.ready_orders}</strong>
          </div>
        </div>
      </section>

      <div className="dashboard__quick" aria-label="Acciones rápidas">
        <Button onClick={() => onNavigate("Nuevo pedido")}>Nuevo pedido</Button>
        <Button variant="secondary" onClick={() => onNavigate("Nueva cotizacion")}>
          Nueva cotización
        </Button>
      </div>

      <div className="dashboard__grid">
        <section className="panel">
          <div className="panel__header">
            <h2>Ventas diarias · {dashboard.period.label}</h2>
          </div>
          <div
            className="chart"
            role="img"
            aria-label={`Ventas diarias de ${dashboard.period.label}`}
          >
            {dashboard.daily_sales.map((entry) => (
              <div key={entry.day} className="chart__col">
                <div
                  className={`chart__bar ${entry.sales_minor === max && max > 0 ? "chart__bar--max" : ""}`.trim()}
                  style={{
                    height: `${entry.sales_minor === 0 || max === 0 ? 2 : Math.max(4, (entry.sales_minor / max) * 100)}%`,
                  }}
                  title={`${entry.day} de ${dashboard.period.label}: ${formatMinor(entry.sales_minor)}`}
                />
              </div>
            ))}
          </div>
          <div className="chart__labels" aria-hidden="true">
            {chartLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Necesita atención</h2>
          </div>
          {dashboard.attention.length === 0 ? (
            <p className="dashboard-state dashboard-state--inline">No hay alertas pendientes.</p>
          ) : (
            <ul className="attention-list">
              {dashboard.attention.map((item) => {
                const Icon = ATTENTION_ICONS[item.key];
                return (
                  <li key={item.key} className="attention-list__row">
                    <span className="attention-list__text">
                      <Icon size={16} aria-hidden="true" />
                      {ATTENTION_TEXT[item.key](item.count)}
                    </span>
                    <Button size="sm" variant="secondary" onClick={() => onNavigate(item.target)}>
                      {item.action}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Pedidos pendientes</h2>
            <Button size="sm" variant="secondary" onClick={() => onNavigate("Pedidos")}>
              Ver todos
            </Button>
          </div>
          {dashboard.pending_orders.length === 0 ? (
            <p className="dashboard-state dashboard-state--inline">No hay pedidos pendientes.</p>
          ) : (
            <ul className="order-list">
              {dashboard.pending_orders.map((order) => (
                <li key={order.document_number} className="order-list__row">
                  <div className="order-list__main">
                    <strong>
                      {documentLabel(order.document_number)} ·{" "}
                      {order.customer_name ?? "Sin cliente asignado"}
                    </strong>
                    <span>
                      {order.item_count} {order.item_count === 1 ? "producto" : "productos"} ·{" "}
                      {formatMinor(order.total_minor)}
                    </span>
                    <span className="order-list__payment">
                      Pagado {formatMinor(order.paid_minor)} · Pendiente{" "}
                      {formatMinor(order.balance_minor)}
                    </span>
                    <span className="order-list__progress" aria-hidden="true">
                      <span
                        style={{ width: `${paidPercent(order.total_minor, order.paid_minor)}%` }}
                      />
                    </span>
                  </div>
                  <div className="order-list__actions">
                    {order.cut_requested ? <Badge tone="warning">Corte solicitado</Badge> : null}
                    <Button size="sm" variant="secondary" onClick={() => onNavigate("Pedidos")}>
                      Ver pedido
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Actividad reciente</h2>
          </div>
          {dashboard.activity.length === 0 ? (
            <p className="dashboard-state dashboard-state--inline">No hay actividad reciente.</p>
          ) : (
            <ul className="activity-list">
              {dashboard.activity.map((item, index) => {
                const Icon = ACTIVITY_ICONS[item.kind];
                return (
                  <li
                    key={`${item.kind}-${item.document_number}-${index}`}
                    className="activity-list__row"
                  >
                    <span className="activity-list__icon" aria-hidden="true">
                      <Icon size={15} />
                    </span>
                    <span className="activity-list__text">{activityText(item, formatMinor)}</span>
                    <time dateTime={item.occurred_at}>{activityTime(item.occurred_at)}</time>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      {dashboard.opportunities.map((opportunity) => (
        <section className="opportunity" key={opportunity.key}>
          <span>
            {opportunity.count}{" "}
            {opportunity.count === 1 ? "cliente valioso lleva" : "clientes valiosos llevan"} +6
            meses sin comprar
          </span>
          <Button size="sm" variant="secondary" onClick={() => onNavigate(opportunity.target)}>
            Ver clientes
          </Button>
        </section>
      ))}
    </div>
  );
}
