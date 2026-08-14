import { useState } from "react";

import { Badge, Button, Tabs } from "@publiex/ui";
import { MessageCircle, UserPlus } from "lucide-react";

import { customers } from "./customers-data";
import { CustomerDetailPage } from "./CustomerDetailPage";
import { MoneyText } from "../../app/currency";
import "./customers.css";

type CustomerFilter = "todos" | "saldo" | "inactivos";

interface CustomersPageProps {
  onNavigate: (module: string) => void;
}

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "saldo", label: "Con saldo" },
  { id: "inactivos", label: "+6 meses sin comprar" },
] as const;

export function CustomersPage({ onNavigate }: CustomersPageProps) {
  const [filter, setFilter] = useState<CustomerFilter>("todos");
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);

  const withBalance = customers.filter((customer) => customer.balance !== "$0");
  const stale = customers.filter((customer) => customer.stale);
  const visible = filter === "todos" ? customers : filter === "saldo" ? withBalance : stale;

  if (selectedCustomer) {
    const customer = customers.find((item) => item.name === selectedCustomer);
    if (customer) {
      return (
        <CustomerDetailPage
          customer={customer}
          onBack={() => setSelectedCustomer(null)}
          onNavigate={onNavigate}
        />
      );
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Clientes</h1>
          <p>
            {customers.length} clientes · {withBalance.length} con saldo · {stale.length} por
            contactar
          </p>
        </div>
        <div className="page__actions">
          <Button>
            <UserPlus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nuevo cliente
          </Button>
        </div>
      </header>

      <Tabs
        tabs={FILTERS}
        value={filter}
        onChange={(id) => setFilter(id as CustomerFilter)}
        aria-label="Filtrar clientes"
      />

      <section className="page__panel" aria-label="Clientes para contactar">
        <div className="page__panel-head">
          <h2>Clientes para contactar</h2>
          <Badge tone="warning">{stale.length} clientes</Badge>
        </div>
        <ul className="data-list">
          {stale.map((customer) => (
            <li key={customer.name} className="data-list__row customers-contact__row">
              <div className="data-row__main">
                <strong>{customer.name}</strong>
                <span>
                  {customer.orders} pedidos · <MoneyText value={customer.purchased} />
                </span>
              </div>
              <span className="data-row__hint">Última compra: {customer.lastPurchase}</span>
              <div className="data-row__actions">
                <Button size="sm" variant="secondary">
                  <MessageCircle size={14} aria-hidden="true" />
                  WhatsApp
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSelectedCustomer(customer.name)}
                >
                  Ver ficha
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="page__panel" aria-label="Lista de clientes">
        <div className="data-list__head customers-list__row" aria-hidden="true">
          <span>Cliente</span>
          <span>Pedidos</span>
          <span>Comprado</span>
          <span>Saldo</span>
          <span>Última compra</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {visible.map((customer) => (
            <li key={customer.name} className="data-list__row customers-list__row">
              <div className="data-row__main">
                <strong>{customer.name}</strong>
                <span className="customers-list__meta">
                  <Badge tone={customer.type === "Empresa" ? "info" : "neutral"}>
                    {customer.type}
                  </Badge>
                  {customer.phone}
                </span>
              </div>
              <div className="data-row__cell" data-label="Pedidos">
                <strong>{customer.orders}</strong>
              </div>
              <div className="data-row__cell" data-label="Comprado">
                <strong>
                  <MoneyText value={customer.purchased} />
                </strong>
              </div>
              <div className="data-row__cell" data-label="Saldo">
                {customer.balance === "$0" ? (
                  <Badge tone="success">Sin saldo</Badge>
                ) : (
                  <Badge tone="danger">
                    <MoneyText value={customer.balance} />
                  </Badge>
                )}
              </div>
              <div className="data-row__cell" data-label="Última compra">
                <span className={customer.stale ? "customers-list__stale" : ""}>
                  {customer.lastPurchase}
                </span>
              </div>
              <div className="data-row__actions">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setSelectedCustomer(customer.name)}
                >
                  Ver
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
