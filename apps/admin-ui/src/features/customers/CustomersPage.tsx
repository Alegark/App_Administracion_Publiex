import { useState } from "react";

import { Badge, Button, Tabs } from "@publiex/ui";
import { UserPlus } from "lucide-react";

import { CustomerDetailPage } from "./CustomerDetailPage";
import { CustomerQuickCreate } from "./CustomerQuickCreate";
import { customerDisplayName, useCustomers } from "./useCustomers";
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
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { status, customers, reload } = useCustomers();

  // El saldo y la inactividad se calculan desde pedidos/pagos, aún sin datos.
  const withBalance = customers.filter(() => false);
  const inactive = customers.filter(() => false);
  const visible = filter === "todos" ? customers : filter === "saldo" ? withBalance : inactive;

  if (selectedId) {
    const customer = customers.find((item) => item.id === selectedId);
    if (customer) {
      return (
        <CustomerDetailPage
          customer={customer}
          onBack={() => setSelectedId(null)}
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
            {customers.length} clientes · {withBalance.length} con saldo · {inactive.length} por
            contactar
          </p>
        </div>
        <div className="page__actions">
          <Button onClick={() => setCreateOpen(true)}>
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

      <section className="page__panel" aria-label="Lista de clientes">
        <div className="data-list__head customers-list__row" aria-hidden="true">
          <span>Cliente</span>
          <span>Pedidos</span>
          <span>Comprado</span>
          <span>Saldo</span>
          <span>Última compra</span>
          <span>Acciones</span>
        </div>

        {status === "loading" ? (
          <p className="customer-detail__empty">Cargando clientes…</p>
        ) : status === "error" ? (
          <p className="customer-detail__empty">No se pudieron cargar los clientes.</p>
        ) : visible.length === 0 ? (
          <p className="customer-detail__empty">
            {customers.length === 0
              ? "Todavía no hay clientes. Crea el primero."
              : "No hay clientes en este filtro."}
          </p>
        ) : (
          <ul className="data-list">
            {visible.map((customer) => (
              <li key={customer.id} className="data-list__row customers-list__row">
                <div className="data-row__main">
                  <strong>{customerDisplayName(customer)}</strong>
                  <span className="customers-list__meta">
                    <Badge tone={customer.type === "empresa" ? "info" : "neutral"}>
                      {customer.type === "empresa" ? "Empresa" : "Persona"}
                    </Badge>
                    {customer.phone ?? "Sin teléfono"}
                  </span>
                </div>
                <div className="data-row__cell" data-label="Pedidos">
                  <strong>0</strong>
                </div>
                <div className="data-row__cell" data-label="Comprado">
                  <strong>—</strong>
                </div>
                <div className="data-row__cell" data-label="Saldo">
                  <Badge tone="success">Sin saldo</Badge>
                </div>
                <div className="data-row__cell" data-label="Última compra">
                  <span>—</span>
                </div>
                <div className="data-row__actions">
                  <Button size="sm" variant="secondary" onClick={() => setSelectedId(customer.id)}>
                    Ver
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <CustomerQuickCreate
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => void reload()}
      />
    </div>
  );
}
