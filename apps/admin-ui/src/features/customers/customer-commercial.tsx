import type { ReactNode } from "react";

import type {
  CustomerInsights,
  OrderSummary,
  PaymentListItem,
  PaymentPageResponse,
  QuoteSummary,
} from "@publiex/api-contract";
import { Badge, Button } from "@publiex/ui";
import { Eye, RefreshCw } from "lucide-react";

import {
  formatOrderDate,
  formatOrderMoney,
  orderStatusLabel,
  orderStatusTone,
} from "../orders/orders-data";
import { formatPaymentAmount, formatPaymentDate } from "../payments/payments-format";
import {
  type CustomerCommercialData,
  type CustomerCommercialTab,
  type CustomerResourceState,
} from "./customer-commercial-state";

interface CustomerCommercialPanelProps {
  readonly tab: CustomerCommercialTab;
  readonly data: CustomerCommercialData;
  readonly onNavigate: (module: string) => void;
}

function ResourceState({
  state,
  emptyMessage,
  onRetry,
  children,
}: {
  readonly state: CustomerResourceState<unknown>;
  readonly emptyMessage: string;
  readonly onRetry: () => void;
  readonly children: ReactNode;
}) {
  if (state.status === "loading") {
    return (
      <p className="customer-commercial__state" role="status" aria-live="polite">
        <RefreshCw size={16} aria-hidden="true" /> Cargando…
      </p>
    );
  }
  if (state.status === "error") {
    return (
      <div className="customer-commercial__state" role="alert">
        <p>No se pudo cargar esta sección.</p>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" /> Reintentar
        </Button>
      </div>
    );
  }
  if (Array.isArray(state.data) && state.data.length === 0) {
    return <p className="customer-commercial__state">{emptyMessage}</p>;
  }
  if (
    state.data &&
    typeof state.data === "object" &&
    "payments" in state.data &&
    Array.isArray(state.data.payments) &&
    state.data.payments.length === 0
  ) {
    return <p className="customer-commercial__state">{emptyMessage}</p>;
  }
  return <>{children}</>;
}

function PanelHeader({
  title,
  count,
  onNavigate,
  navigateTo,
}: {
  readonly title: string;
  readonly count: number;
  readonly onNavigate?: () => void;
  readonly navigateTo?: string;
}) {
  return (
    <div className="page__panel-head customer-commercial__head">
      <div>
        <h2>{title}</h2>
        <p className="page__secondary">
          {count} {count === 1 ? "registro" : "registros"}
        </p>
      </div>
      {onNavigate && navigateTo ? (
        <Button size="sm" variant="secondary" onClick={onNavigate}>
          Ver historial
        </Button>
      ) : null}
    </div>
  );
}

function SummaryPanel({
  orders,
  insights,
  onRetry,
  onRetryInsights,
  onNavigate,
}: {
  readonly orders: CustomerResourceState<readonly OrderSummary[]>;
  readonly insights: CustomerResourceState<CustomerInsights>;
  readonly onRetry: () => void;
  readonly onRetryInsights: () => void;
  readonly onNavigate: (module: string) => void;
}) {
  const recent = orders.status === "ready" ? orders.data.slice(0, 5) : [];
  return (
    <section className="page__panel customer-commercial" aria-label="Resumen del cliente">
      <PanelHeader
        title="Actividad reciente"
        count={recent.length}
        onNavigate={() => onNavigate("Pedidos")}
        navigateTo="Pedidos"
      />
      <ResourceState
        state={orders as CustomerResourceState<unknown>}
        emptyMessage="Aún no hay pedidos para este cliente."
        onRetry={onRetry}
      >
        <div className="data-list__head customer-commercial__row" aria-hidden="true">
          <span>Pedido</span>
          <span>Total y pago</span>
          <span>Estado</span>
        </div>
        <ul className="data-list">
          {recent.map((order) => (
            <li key={order.id} className="data-list__row customer-commercial__row">
              <div className="data-row__main" data-label="Pedido">
                <strong>#{order.document_number}</strong>
                <span className="data-row__hint">{formatOrderDate(order.business_date)}</span>
              </div>
              <div className="data-row__main" data-label="Total y pago">
                <strong>{formatOrderMoney(order.total_minor)}</strong>
                <span className="data-row__hint">
                  Pagado {formatOrderMoney(order.paid_minor)} · Pendiente{" "}
                  {formatOrderMoney(order.balance_minor)}
                </span>
              </div>
              <div className="data-row__cell" data-label="Estado">
                <Badge tone={orderStatusTone[order.status]}>{orderStatusLabel[order.status]}</Badge>
              </div>
            </li>
          ))}
        </ul>
      </ResourceState>
      <CustomerInsightsPanel state={insights} onRetry={onRetryInsights} />
    </section>
  );
}

function CustomerInsightsPanel({
  state,
  onRetry,
}: {
  readonly state: CustomerResourceState<CustomerInsights>;
  readonly onRetry: () => void;
}) {
  if (state.status === "loading") {
    return (
      <div className="customer-commercial__insights" role="status" aria-live="polite">
        <p className="customer-commercial__state">
          <RefreshCw size={16} aria-hidden="true" /> Cargando datos destacados…
        </p>
      </div>
    );
  }
  if (state.status === "error") {
    return (
      <div className="customer-commercial__insights" role="alert">
        <p className="customer-commercial__state">No se pudieron cargar los datos destacados.</p>
        <Button size="sm" variant="secondary" onClick={onRetry}>
          <RefreshCw size={15} aria-hidden="true" /> Reintentar
        </Button>
      </div>
    );
  }

  const units = state.data.units_purchased.toLocaleString("es-VE");
  return (
    <div className="customer-commercial__insights" aria-label="Datos destacados del cliente">
      <div className="customer-commercial__insight-metric">
        <span>Unidades compradas</span>
        <strong>{units}</strong>
      </div>
      {state.data.frequent_products.length > 0 ? (
        <div className="customer-commercial__frequent">
          <h3>Productos frecuentes</h3>
          <ul>
            {state.data.frequent_products.map((product) => (
              <li key={product.product_name}>
                <span>{product.product_name}</span>
                <span>
                  {product.units_purchased.toLocaleString("es-VE")}{" "}
                  {product.units_purchased === 1 ? "unidad" : "unidades"} · {product.order_count}{" "}
                  {product.order_count === 1 ? "pedido" : "pedidos"}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {state.data.important_note ? (
        <aside className="customer-commercial__important-note" aria-label="Nota importante">
          <strong>★ Nota importante</strong>
          <p>{state.data.important_note.text}</p>
        </aside>
      ) : null}
    </div>
  );
}

function OrdersPanel({
  orders,
  onRetry,
  onNavigate,
}: {
  readonly orders: CustomerResourceState<readonly OrderSummary[]>;
  readonly onRetry: () => void;
  readonly onNavigate: (module: string) => void;
}) {
  return (
    <section className="page__panel customer-commercial" aria-label="Pedidos del cliente">
      <PanelHeader title="Pedidos" count={orders.status === "ready" ? orders.data.length : 0} />
      <ResourceState
        state={orders as CustomerResourceState<unknown>}
        emptyMessage="Aún no hay pedidos para este cliente."
        onRetry={onRetry}
      >
        <div
          className="data-list__head customer-commercial__row customer-commercial__row--orders"
          aria-hidden="true"
        >
          <span>Pedido</span>
          <span>Total y productos</span>
          <span>Estado</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {orders.data.map((order) => (
            <li
              key={order.id}
              className="data-list__row customer-commercial__row customer-commercial__row--orders"
            >
              <div className="data-row__main" data-label="Pedido">
                <strong>#{order.document_number}</strong>
                <span className="data-row__hint">{formatOrderDate(order.business_date)}</span>
              </div>
              <div className="data-row__main" data-label="Total y productos">
                <strong>{formatOrderMoney(order.total_minor)}</strong>
                <span className="data-row__hint">
                  {order.item_count} {order.item_count === 1 ? "producto" : "productos"}
                </span>
              </div>
              <div className="data-row__cell" data-label="Estado">
                <Badge tone={orderStatusTone[order.status]}>{orderStatusLabel[order.status]}</Badge>
              </div>
              <div className="data-row__actions">
                <Button size="sm" variant="secondary" onClick={() => onNavigate("Pedidos")}>
                  <Eye size={14} aria-hidden="true" /> Ver
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </ResourceState>
    </section>
  );
}

function QuotesPanel({
  quotes,
  onRetry,
  onNavigate,
}: {
  readonly quotes: CustomerResourceState<readonly QuoteSummary[]>;
  readonly onRetry: () => void;
  readonly onNavigate: (module: string) => void;
}) {
  const statusLabel: Record<QuoteSummary["status"], string> = {
    open: "Abierta",
    converted: "Convertida",
    closed: "Cerrada",
  };
  const statusTone: Record<QuoteSummary["status"], "warning" | "success" | "neutral"> = {
    open: "warning",
    converted: "success",
    closed: "neutral",
  };
  return (
    <section className="page__panel customer-commercial" aria-label="Cotizaciones del cliente">
      <PanelHeader
        title="Cotizaciones"
        count={quotes.status === "ready" ? quotes.data.length : 0}
      />
      <ResourceState
        state={quotes as CustomerResourceState<unknown>}
        emptyMessage="Aún no hay cotizaciones para este cliente."
        onRetry={onRetry}
      >
        <div
          className="data-list__head customer-commercial__row customer-commercial__row--quotes"
          aria-hidden="true"
        >
          <span>Cotización</span>
          <span>Total</span>
          <span>Estado</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {quotes.data.map((quote) => (
            <li
              key={quote.id}
              className="data-list__row customer-commercial__row customer-commercial__row--quotes"
            >
              <div className="data-row__main" data-label="Cotización">
                <strong>#{quote.document_number}</strong>
                <span className="data-row__hint">{quote.business_date}</span>
              </div>
              <div className="data-row__cell" data-label="Total">
                <strong>{formatOrderMoney(quote.total_minor)}</strong>
              </div>
              <div className="data-row__cell" data-label="Estado">
                <Badge tone={statusTone[quote.status]}>{statusLabel[quote.status]}</Badge>
              </div>
              <div className="data-row__actions">
                <Button size="sm" variant="secondary" onClick={() => onNavigate("Cotizaciones")}>
                  <Eye size={14} aria-hidden="true" /> Ver
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </ResourceState>
    </section>
  );
}

function PaymentsPanel({
  payments,
  onRetry,
}: {
  readonly payments: CustomerResourceState<PaymentPageResponse>;
  readonly onRetry: () => void;
}) {
  const page = payments.data;
  return (
    <section className="page__panel customer-commercial" aria-label="Pagos del cliente">
      <PanelHeader title="Pagos" count={payments.status === "ready" ? page.total : 0} />
      <ResourceState
        state={payments as CustomerResourceState<unknown>}
        emptyMessage="Aún no hay pagos para este cliente."
        onRetry={onRetry}
      >
        <div
          className="data-list__head customer-commercial__row customer-commercial__row--payments"
          aria-hidden="true"
        >
          <span>Pago</span>
          <span>Pedido</span>
          <span>Monto</span>
          <span>Método</span>
        </div>
        <ul className="data-list">
          {page.payments.map((payment) => (
            <PaymentRow key={payment.id} payment={payment} />
          ))}
        </ul>
      </ResourceState>
    </section>
  );
}

function PaymentRow({ payment }: { readonly payment: PaymentListItem }) {
  return (
    <li className="data-list__row customer-commercial__row customer-commercial__row--payments">
      <div className="data-row__main" data-label="Pago">
        <strong>{payment.id}</strong>
        <span className="data-row__hint">{formatPaymentDate(payment.received_at)}</span>
      </div>
      <div className="data-row__cell" data-label="Pedido">
        <Badge tone="neutral">#{payment.order_document_number}</Badge>
      </div>
      <div className="data-row__cell customer-commercial__money" data-label="Monto">
        <strong>{formatPaymentAmount(payment)}</strong>
      </div>
      <div className="data-row__cell" data-label="Método">
        {payment.method_label_snapshot}
      </div>
    </li>
  );
}

export function CustomerCommercialPanel({ tab, data, onNavigate }: CustomerCommercialPanelProps) {
  if (tab === "resumen") {
    return (
      <SummaryPanel
        orders={data.orders}
        insights={data.insights}
        onRetry={data.retryOrders}
        onRetryInsights={data.retryInsights}
        onNavigate={onNavigate}
      />
    );
  }
  if (tab === "pedidos") {
    return <OrdersPanel orders={data.orders} onRetry={data.retryOrders} onNavigate={onNavigate} />;
  }
  if (tab === "cotizaciones") {
    return <QuotesPanel quotes={data.quotes} onRetry={data.retryQuotes} onNavigate={onNavigate} />;
  }
  return <PaymentsPanel payments={data.payments} onRetry={data.retryPayments} />;
}
