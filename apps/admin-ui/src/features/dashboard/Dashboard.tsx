import {
  Clock,
  CreditCard,
  FileCheck2,
  FileText,
  Package,
  PackagePlus,
  Truck,
  Users,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Badge, Button } from "@publiex/ui";

import { MoneyText } from "../../app/currency";
import { useCurrency } from "../../app/currency-utils";
import {
  attentionItems,
  dailySales,
  opportunity,
  pendingOrders,
  recentActivity,
} from "./dashboard-data";
import "./dashboard.css";

interface DashboardProps {
  onNavigate: (module: string) => void;
}

const MONTH = "Agosto";
const CHART_LABELS = [1, 5, 10, 15, 20, 25, 31];

const ATTENTION_ICONS: Record<string, LucideIcon> = {
  package: Package,
  users: Users,
  file: FileText,
  clock: Clock,
};

const ACTIVITY_ICONS: Record<string, LucideIcon> = {
  "package-plus": PackagePlus,
  card: CreditCard,
  "file-check": FileCheck2,
  truck: Truck,
};

function paidPercent(order: (typeof pendingOrders)[number]): number {
  const total = Number.parseFloat(order.total.replace(/[^0-9.-]/g, ""));
  const paid = Number.parseFloat(order.paid.replace(/[^0-9.-]/g, ""));
  if (!Number.isFinite(total) || total <= 0) {
    return 100;
  }
  return Math.min(100, Math.max(0, (paid / total) * 100));
}

export function Dashboard({ onNavigate }: DashboardProps) {
  const max = Math.max(...dailySales);
  const { format } = useCurrency();

  return (
    <div className="dashboard">
      <section className="metrics" aria-label="Resumen del mes">
        <div className="metrics__main">
          <span className="metrics__label">Ventas del mes</span>
          <strong className="metrics__value">{format(4860)}</strong>
          <span className="metrics__hint">Agosto 2026</span>
        </div>
        <div className="metrics__secondary">
          <div>
            <span>Por cobrar</span>
            <strong>{format(430)}</strong>
          </div>
          <div>
            <span>Pedidos pendientes</span>
            <strong>7</strong>
          </div>
          <div>
            <span>Hechos por entregar</span>
            <strong>3</strong>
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
            <h2>Ventas diarias · {MONTH}</h2>
          </div>
          <div className="chart" role="img" aria-label={`Ventas diarias de ${MONTH} 2026`}>
            {dailySales.map((value, index) => (
              <div key={index} className="chart__col">
                <div
                  className={`chart__bar ${value === max ? "chart__bar--max" : ""}`.trim()}
                  style={{ height: `${value === 0 ? 2 : Math.max(4, (value / max) * 100)}%` }}
                  title={`${index + 1} de ${MONTH}: ${format(value)}`}
                />
              </div>
            ))}
          </div>
          <div className="chart__labels" aria-hidden="true">
            {CHART_LABELS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Necesita atención</h2>
          </div>
          <ul className="attention-list">
            {attentionItems.map((item) => {
              const Icon = ATTENTION_ICONS[item.icon];
              return (
                <li key={item.text} className="attention-list__row">
                  <span className="attention-list__text">
                    {Icon ? <Icon size={16} aria-hidden="true" /> : null}
                    {item.text}
                  </span>
                  <Button size="sm" variant="secondary" onClick={() => onNavigate(item.target)}>
                    {item.action}
                  </Button>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Pedidos pendientes</h2>
            <Button size="sm" variant="secondary" onClick={() => onNavigate("Pedidos")}>
              Ver todos
            </Button>
          </div>
          <ul className="order-list">
            {pendingOrders.map((order) => (
              <li key={order.id} className="order-list__row">
                <div className="order-list__main">
                  <strong>
                    {order.id} · {order.customer}
                  </strong>
                  <span>
                    {order.items} {order.items === 1 ? "producto" : "productos"} ·{" "}
                    <MoneyText value={order.total} />
                  </span>
                  <span className="order-list__payment">
                    Pagado <MoneyText value={order.paid} /> · Pendiente{" "}
                    <MoneyText value={order.balance} />
                  </span>
                  <span className="order-list__progress" aria-hidden="true">
                    <span style={{ width: `${paidPercent(order)}%` }} />
                  </span>
                </div>
                <div className="order-list__actions">
                  {order.cut ? <Badge tone="warning">Corte solicitado</Badge> : null}
                  <Button size="sm" variant="secondary">
                    Marcar hecho
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <div className="panel__header">
            <h2>Actividad reciente</h2>
          </div>
          <ul className="activity-list">
            {recentActivity.map((item) => {
              const Icon = ACTIVITY_ICONS[item.icon];
              return (
                <li key={item.text} className="activity-list__row">
                  <span className="activity-list__icon" aria-hidden="true">
                    {Icon ? <Icon size={15} /> : null}
                  </span>
                  <span className="activity-list__text">{item.text}</span>
                  <time>{item.time}</time>
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section className="opportunity">
        <span>{opportunity}</span>
        <Button size="sm" variant="secondary" onClick={() => onNavigate("Clientes")}>
          Ver clientes
        </Button>
      </section>
    </div>
  );
}
