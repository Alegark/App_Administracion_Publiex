import { useEffect, useRef, useState } from "react";

import type { CustomerSummary } from "@publiex/api-contract";
import { Badge, Button, SearchInput, Tabs } from "@publiex/ui";
import { UserPlus } from "lucide-react";

import { getCustomer } from "./customers-api";
import { CustomerDetailPage } from "./CustomerDetailPage";
import { CustomerFormModal } from "./CustomerFormModal";
import { createCustomerDetailCoordinator, type CustomerDetailState } from "./customer-contact";
import {
  createCustomerSearchController,
  customerDisplayName,
  useCustomers,
  type CustomerSearchController,
  type CustomersLoadState,
} from "./useCustomers";
import "./customers.css";

type CustomerFilter = "todos" | "saldo" | "inactivos";

interface CustomersPageProps {
  onNavigate: (module: string) => void;
  readonly initialCustomerId?: string | null;
}

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "saldo", label: "Con saldo" },
  { id: "inactivos", label: "+6 meses sin comprar" },
] as const;

export interface CustomersListPanelProps {
  status: CustomersLoadState["status"];
  customers: CustomerSummary[];
  query: string;
  onRetry: () => void;
  onSelect: (id: string) => void;
}

export function CustomersListPanel({
  status,
  customers,
  query,
  onRetry,
  onSelect,
}: CustomersListPanelProps) {
  return (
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
        <p className="customer-detail__empty" role="status">
          Cargando clientes…
        </p>
      ) : status === "error" ? (
        <div>
          <p className="customer-detail__empty" role="status">
            No se pudieron cargar los clientes.
          </p>
          <div className="customers-list__retry">
            <Button variant="secondary" onClick={onRetry}>
              Reintentar
            </Button>
          </div>
        </div>
      ) : customers.length === 0 ? (
        <p className="customer-detail__empty" role="status">
          {query
            ? `No se encontraron clientes para “${query}”.`
            : "Todavía no hay clientes. Crea el primero."}
        </p>
      ) : (
        <ul className="data-list">
          {customers.map((customer) => (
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
                <Button size="sm" variant="secondary" onClick={() => onSelect(customer.id)}>
                  Ver
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function CustomersPage({ onNavigate, initialCustomerId = null }: CustomersPageProps) {
  const [filter, setFilter] = useState<CustomerFilter>("todos");
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<CustomerDetailState>({ status: "idle" });
  const [query, setQuery] = useState("");
  const activeQuery = query.trim();
  const { status, customers, reload, begin } = useCustomers();
  const detailCoordinator = useRef<ReturnType<typeof createCustomerDetailCoordinator> | null>(null);
  const searchController = useRef<CustomerSearchController | null>(null);
  if (!detailCoordinator.current) {
    detailCoordinator.current = createCustomerDetailCoordinator(getCustomer);
  }
  if (!searchController.current) {
    searchController.current = createCustomerSearchController({ begin, reload });
  }
  useEffect(() => {
    return () => {
      detailCoordinator.current?.invalidate();
      searchController.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (!initialCustomerId) return;
    setSelectedId(initialCustomerId);
    void detailCoordinator.current?.load(initialCustomerId, setDetailState).catch(() => undefined);
  }, [initialCustomerId]);

  // El saldo y la inactividad se calculan desde pedidos/pagos, aún sin datos.
  const withBalance = customers.filter(() => false);
  const inactive = customers.filter(() => false);
  const visible = filter === "todos" ? customers : filter === "saldo" ? withBalance : inactive;

  function selectCustomer(id: string) {
    setSelectedId(id);
    void detailCoordinator.current?.load(id, setDetailState).catch(() => undefined);
  }

  function backToList() {
    detailCoordinator.current?.invalidate();
    setSelectedId(null);
    setDetailState({ status: "idle" });
  }

  function reloadForQuery(term: string) {
    void reload(term ? { q: term } : undefined);
  }

  function handleSearchChange(value: string) {
    const bounded = value.slice(0, 100);
    setQuery(bounded);
    searchController.current?.type(bounded);
  }

  function clearSearch() {
    setQuery("");
    searchController.current?.clear();
  }

  if (selectedId) {
    if (detailState.status === "loading" || detailState.status === "idle") {
      return (
        <div className="page customer-detail">
          <Button variant="secondary" onClick={backToList}>
            Volver
          </Button>
          <section className="page__panel" aria-live="polite">
            <p className="customer-detail__empty">Cargando cliente…</p>
          </section>
        </div>
      );
    }

    if (detailState.status === "error") {
      return (
        <div className="page customer-detail">
          <Button variant="secondary" onClick={backToList}>
            Volver
          </Button>
          <section className="page__panel" aria-live="polite">
            <p className="customer-detail__empty">No se pudo cargar el cliente.</p>
            <div className="customer-detail__retry">
              <Button variant="secondary" onClick={() => selectCustomer(selectedId)}>
                Reintentar
              </Button>
            </div>
          </section>
        </div>
      );
    }

    return (
      <CustomerDetailPage
        customer={detailState.customer}
        onBack={backToList}
        onNavigate={onNavigate}
        onReload={() => reloadForQuery(activeQuery)}
        onSaved={(customer) => {
          setDetailState({ status: "ready", customer });
        }}
      />
    );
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

      <div className="customers-search" role="search">
        <SearchInput
          placeholder="Buscar por nombre, teléfono, documento o correo"
          value={query}
          onChange={(event) => handleSearchChange(event.target.value)}
          onClear={clearSearch}
          maxLength={100}
          aria-label="Buscar clientes"
        />
      </div>

      <CustomersListPanel
        status={status}
        customers={visible}
        query={activeQuery}
        onRetry={() => reloadForQuery(activeQuery)}
        onSelect={selectCustomer}
      />

      <CustomerFormModal
        mode="create"
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSaved={() => reloadForQuery(activeQuery)}
      />
    </div>
  );
}
