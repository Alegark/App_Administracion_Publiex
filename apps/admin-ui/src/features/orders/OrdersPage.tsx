import { useState } from "react";

import { Badge, Button, Tabs } from "@publiex/ui";
import { Plus } from "lucide-react";

import { orderStatusLabel, orderStatusTone, orders } from "./orders-data";
import { OrderDetailPage } from "./OrderDetailPage";
import { MoneyText } from "../../app/currency";
import "./orders.css";

type OrderFilter = "pendiente" | "hecho" | "entregado" | "todos";

interface OrdersPageProps {
  onNavigate: (module: string) => void;
}

const FILTERS = [
  { id: "pendiente", label: "Pendientes" },
  { id: "hecho", label: "Hechos" },
  { id: "entregado", label: "Entregados" },
  { id: "todos", label: "Todos" },
] as const;

export function OrdersPage({ onNavigate }: OrdersPageProps) {
  const [filter, setFilter] = useState<OrderFilter>("pendiente");
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);

  const visible = filter === "todos" ? orders : orders.filter((order) => order.status === filter);

  if (selectedOrder) {
    const order = orders.find((item) => item.id === selectedOrder);
    if (order) {
      return (
        <OrderDetailPage
          order={order}
          onBack={() => setSelectedOrder(null)}
          onNavigate={onNavigate}
        />
      );
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Pedidos</h1>
          <p>7 pendientes · 3 hechos por entregar</p>
        </div>
        <div className="page__actions">
          <Button onClick={() => onNavigate("Nuevo pedido")}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nuevo pedido
          </Button>
        </div>
      </header>

      <Tabs
        tabs={FILTERS}
        value={filter}
        onChange={(id) => setFilter(id as OrderFilter)}
        aria-label="Filtrar pedidos"
      />

      <section className="page__panel" aria-label="Lista de pedidos">
        <div className="data-list__head orders-list__row" aria-hidden="true">
          <span>Pedido</span>
          <span>Cliente</span>
          <span>Total</span>
          <span>Estado</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {visible.map((order) => (
            <li key={order.id} className="data-list__row orders-list__row">
              <div className="data-row__main">
                <strong>{order.id}</strong>
                <span className="data-row__hint">{order.created}</span>
              </div>
              <div className="data-row__main">
                <strong>{order.customer}</strong>
                <span>
                  {order.items} {order.items === 1 ? "producto" : "productos"}
                </span>
              </div>
              <div className="data-row__main">
                <strong>
                  <MoneyText value={order.total} />
                </strong>
                <span className="data-row__hint">
                  Pagado <MoneyText value={order.paid} /> · Pendiente{" "}
                  <MoneyText value={order.balance} />
                </span>
              </div>
              <div className="data-row__cell">
                <div className="orders-list__badges">
                  <Badge tone={orderStatusTone[order.status]}>
                    {orderStatusLabel[order.status]}
                  </Badge>
                  {order.cut && order.status === "pendiente" ? (
                    <Badge tone="warning">Corte solicitado</Badge>
                  ) : null}
                </div>
              </div>
              <div className="data-row__actions">
                <Button size="sm" variant="secondary" onClick={() => setSelectedOrder(order.id)}>
                  Ver
                </Button>
                {order.status === "pendiente" ? (
                  <Button size="sm" variant="secondary">
                    Marcar hecho
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
