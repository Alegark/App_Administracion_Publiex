import { useState } from "react";

import { Badge, Button, Tabs, useToast } from "@publiex/ui";
import { ArrowLeft, FileText, Mail, MessageCircle, PackagePlus, Phone } from "lucide-react";

import { MoneyText } from "../../app/currency";
import { orders } from "../orders/orders-data";
import { payments } from "../payments/payments-data";
import type { CustomerRow } from "./customers-data";
import "./customer-detail.css";

interface CustomerDetailPageProps {
  customer: CustomerRow;
  onBack: () => void;
  onNavigate: (module: string) => void;
}

type CustomerTab = "resumen" | "pedidos" | "pagos" | "datos" | "notas";

const TABS = [
  { id: "resumen", label: "Resumen" },
  { id: "pedidos", label: "Pedidos" },
  { id: "pagos", label: "Pagos" },
  { id: "datos", label: "Datos" },
  { id: "notas", label: "Notas" },
] as const;

export function CustomerDetailPage({ customer, onBack, onNavigate }: CustomerDetailPageProps) {
  const { toast } = useToast();
  const [tab, setTab] = useState<CustomerTab>("resumen");

  const firstWord = customer.name.split(" ")[0] ?? "";
  const customerOrders = orders
    .filter((order) => order.customer.toLowerCase().includes(firstWord.toLowerCase()))
    .slice(0, 5);
  const customerPayments = payments.slice(0, 3);

  return (
    <div className="page customer-detail">
      <div className="customer-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Volver
        </Button>
        <Badge tone={customer.type === "Empresa" ? "info" : "neutral"}>{customer.type}</Badge>
      </div>

      <header className="customer-detail__header">
        <div className="customer-detail__identity">
          <div className="customer-detail__avatar" aria-hidden="true">
            {customer.name.charAt(0)}
          </div>
          <div className="page__heading">
            <h1>{customer.name}</h1>
            <p>{customer.phone}</p>
          </div>
        </div>
        <div className="customer-detail__actions">
          <Button size="sm" onClick={() => onNavigate("Nuevo pedido")}>
            <PackagePlus size={15} aria-hidden="true" />
            Nuevo pedido
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate("Nueva cotizacion")}>
            <FileText size={15} aria-hidden="true" />
            Cotización
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => toast(`Abriendo WhatsApp con ${customer.name} (demo local).`, "info")}
          >
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => toast(`Abriendo correo para ${customer.name} (demo local).`, "info")}
          >
            <Mail size={15} aria-hidden="true" />
            Correo
          </Button>
        </div>
      </header>

      <section className="customer-detail__metrics" aria-label="Métricas del cliente">
        <div>
          <span>Comprado</span>
          <strong>
            <MoneyText value={customer.purchased} />
          </strong>
        </div>
        <div>
          <span>Pedidos</span>
          <strong>{customer.orders}</strong>
        </div>
        <div>
          <span>Saldo</span>
          <strong className={customer.balance === "$0" ? "customer-detail__ok" : ""}>
            {customer.balance === "$0" ? "Sin saldo" : <MoneyText value={customer.balance} />}
          </strong>
        </div>
        <div>
          <span>Última compra</span>
          <strong className={customer.stale ? "customer-detail__stale" : ""}>
            {customer.lastPurchase}
          </strong>
        </div>
      </section>

      <Tabs
        tabs={TABS}
        value={tab}
        onChange={(id) => setTab(id as CustomerTab)}
        aria-label="Secciones del cliente"
      />

      <div className="customer-detail__tab">
        {tab === "resumen" ? (
          <section className="page__panel" aria-label="Resumen del cliente">
            <div className="page__panel-head">
              <h2>Actividad reciente</h2>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => toast("Ficha ampliada disponible próximamente (demo).", "info")}
              >
                Ver historial
              </Button>
            </div>
            <div className="data-list__head customer-activity__row" aria-hidden="true">
              <span>Pedido</span>
              <span>Total y pago</span>
              <span>Estado</span>
            </div>
            <ul className="data-list">
              {customerOrders.map((order) => (
                <li key={order.id} className="data-list__row customer-activity__row">
                  <div className="data-row__main">
                    <strong>{order.id}</strong>
                    <span className="data-row__hint">{order.created}</span>
                  </div>
                  <div className="data-row__main">
                    <strong>
                      <MoneyText value={order.total} />
                    </strong>
                    <span className="data-row__hint">
                      Pagado <MoneyText value={order.paid} />
                    </span>
                    <span className="data-row__hint">
                      Pendiente <MoneyText value={order.balance} />
                    </span>
                  </div>
                  <div className="data-row__actions">
                    <Badge tone={order.status === "pendiente" ? "warning" : "success"}>
                      {order.status === "pendiente" ? "Pendiente" : "Pagado"}
                    </Badge>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : tab === "pedidos" ? (
          <section className="page__panel" aria-label="Pedidos del cliente">
            <div className="page__panel-head">
              <h2>Pedidos</h2>
              <Badge tone="neutral">{customerOrders.length} recientes</Badge>
            </div>
            <div className="data-list__head customer-list__row" aria-hidden="true">
              <span>Pedido</span>
              <span>Total y productos</span>
              <span>Acciones</span>
            </div>
            <ul className="data-list">
              {customerOrders.map((order) => (
                <li key={order.id} className="data-list__row customer-list__row">
                  <div className="data-row__main">
                    <strong>{order.id}</strong>
                    <span className="data-row__hint">{order.created}</span>
                  </div>
                  <div className="data-row__main">
                    <strong>
                      <MoneyText value={order.total} />
                    </strong>
                    <span className="data-row__hint">
                      {order.items} {order.items === 1 ? "producto" : "productos"}
                    </span>
                  </div>
                  <div className="data-row__actions">
                    <Button size="sm" variant="secondary">
                      Ver
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : tab === "pagos" ? (
          <section className="page__panel" aria-label="Pagos del cliente">
            <div className="page__panel-head">
              <h2>Pagos</h2>
              <Badge tone="neutral">{customerPayments.length} recientes</Badge>
            </div>
            <div className="data-list__head customer-payments__row" aria-hidden="true">
              <span>Pago</span>
              <span>Pedido</span>
              <span>Monto</span>
              <span>Método</span>
            </div>
            <ul className="data-list">
              {customerPayments.map((payment) => (
                <li
                  key={payment.id}
                  className="data-list__row customer-list__row customer-payments__row"
                >
                  <div className="data-row__main">
                    <strong>{payment.id}</strong>
                    <span className="data-row__hint">{payment.date}</span>
                  </div>
                  <div className="data-row__cell" data-label="Pedido">
                    <Badge tone="neutral">{payment.order}</Badge>
                  </div>
                  <div className="data-row__cell" data-label="Monto">
                    <strong>
                      <MoneyText value={payment.amount} />
                    </strong>
                  </div>
                  <div className="data-row__cell" data-label="Método">
                    {payment.method}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ) : tab === "datos" ? (
          <section className="page__panel" aria-label="Datos del cliente">
            <div className="page__panel-head">
              <h2>Datos de contacto</h2>
            </div>
            <dl className="customer-detail__data">
              <div>
                <dt>Nombre</dt>
                <dd>{customer.name}</dd>
              </div>
              <div>
                <dt>Tipo</dt>
                <dd>{customer.type}</dd>
              </div>
              <div>
                <dt>Teléfono</dt>
                <dd>
                  <Phone size={14} aria-hidden="true" />
                  {customer.phone}
                </dd>
              </div>
              <div>
                <dt>Última compra</dt>
                <dd>{customer.lastPurchase}</dd>
              </div>
            </dl>
          </section>
        ) : (
          <section className="page__panel" aria-label="Notas del cliente">
            <div className="page__panel-head">
              <h2>Notas</h2>
              <Button size="sm" variant="secondary">
                Agregar nota
              </Button>
            </div>
            <p className="customer-detail__empty">Todavía no hay notas para este cliente.</p>
          </section>
        )}
      </div>
    </div>
  );
}
