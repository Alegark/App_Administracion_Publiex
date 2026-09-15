import { useContext, useEffect, useRef, useState } from "react";

import type { CustomerSummary } from "@publiex/api-contract";
import { Badge, Button, Input, SearchInput, Tabs } from "@publiex/ui";
import { Eye, UserPlus } from "lucide-react";

import { CurrencyContext } from "../../app/currency-utils";
import { getCustomer } from "./customers-api";
import { CustomerDetailPage } from "./CustomerDetailPage";
import { CustomerFormModal } from "./CustomerFormModal";
import { GoogleContactsImportPanel } from "./GoogleContactsImportPanel";
import type { CustomerNavigationIntent } from "./customer-navigation";
import { createCustomerDetailCoordinator, type CustomerDetailState } from "./customer-contact";
import {
  countCustomerAdvancedFilters,
  customerAdvancedDraftFromFilters,
  customerListRequest,
  EMPTY_CUSTOMER_ADVANCED_DRAFT,
  EMPTY_CUSTOMER_ADVANCED_FILTERS,
  parseCustomerAdvancedFilters,
  type CustomerAdvancedFilterDraft,
  type CustomerAdvancedFilters,
  type CustomerInactivityPreset,
} from "./customer-filters";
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
  readonly initialIntent?: CustomerNavigationIntent | null;
  readonly initialCustomerId?: string | null;
  readonly onIntentConsumed?: () => void;
}

const FILTERS = [
  { id: "todos", label: "Todos" },
  { id: "saldo", label: "Con saldo" },
  { id: "inactivos", label: "+6 meses sin comprar" },
] as const;

const ADVANCED_INACTIVITY_OPTIONS: readonly {
  readonly value: CustomerInactivityPreset;
  readonly label: string;
}[] = [
  { value: "none", label: "Cualquier actividad" },
  { value: "3m", label: "3 meses" },
  { value: "6m", label: "6 meses" },
  { value: "12m", label: "1 año" },
  { value: "custom", label: "Personalizada" },
];

export interface CustomersListPanelProps {
  status: CustomersLoadState["status"];
  customers: CustomerSummary[];
  query: string;
  onRetry: () => void;
  onSelect: (id: string) => void;
  formatMoney?: (minor: number) => string;
  emptyMessage?: string;
}

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

function defaultFormatMoney(minor: number): string {
  return Number.isSafeInteger(minor) && minor >= 0 ? usdFormatter.format(minor / 100) : "—";
}

function formatLastPurchase(value: string | null): string {
  if (!value) return "Sin compras";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function CustomersListPanel({
  status,
  customers,
  query,
  onRetry,
  onSelect,
  formatMoney = defaultFormatMoney,
  emptyMessage = "Todavía no hay clientes. Crea el primero.",
}: CustomersListPanelProps) {
  return (
    <div className="operational-list-container">
      <section className="page__panel customers-list-panel" aria-label="Lista de clientes">
        <div className="data-list__head customers-list__row" aria-hidden="true">
          <span>Cliente</span>
          <span>Actividad</span>
          <span>Comprado</span>
          <span>Saldo</span>
          <span>Ficha</span>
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
            {query ? `No se encontraron clientes para “${query}”.` : emptyMessage}
          </p>
        ) : (
          <ul className="data-list">
            {customers.map((customer) => (
              <li key={customer.id} className="data-list__row customers-list__row">
                <div className="data-row__main customers-list__identity" data-label="Cliente">
                  <strong>{customerDisplayName(customer)}</strong>
                  <span className="customers-list__meta">
                    <Badge tone={customer.type === "empresa" ? "info" : "neutral"}>
                      {customer.type === "empresa" ? "Empresa" : "Persona"}
                    </Badge>
                    {customer.phone ?? "Sin teléfono"}
                  </span>
                </div>
                <div className="data-row__main customers-list__activity" data-label="Actividad">
                  <strong>
                    {customer.order_count} {customer.order_count === 1 ? "pedido" : "pedidos"}
                  </strong>
                  <span
                    className={
                      customer.last_purchase_date ? "data-row__hint" : "customers-list__muted"
                    }
                  >
                    {customer.last_purchase_date
                      ? `Última compra: ${formatLastPurchase(customer.last_purchase_date)}`
                      : "Sin compras"}
                  </span>
                </div>
                <div className="data-row__cell" data-label="Comprado">
                  <strong>{formatMoney(customer.total_spend_minor)}</strong>
                </div>
                <div className="data-row__cell" data-label="Saldo">
                  {customer.balance_minor > 0 ? (
                    <Badge tone="danger">{formatMoney(customer.balance_minor)}</Badge>
                  ) : (
                    <Badge tone="success">Sin saldo</Badge>
                  )}
                </div>
                <div className="data-row__actions" data-label="Ficha">
                  <Button size="sm" variant="secondary" onClick={() => onSelect(customer.id)}>
                    <Eye size={14} aria-hidden="true" /> Ver
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export function CustomersPage({
  onNavigate,
  initialIntent = null,
  initialCustomerId = null,
  onIntentConsumed,
}: CustomersPageProps) {
  const [filter, setFilter] = useState<CustomerFilter>("todos");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [advancedDraft, setAdvancedDraft] = useState<CustomerAdvancedFilterDraft>(
    EMPTY_CUSTOMER_ADVANCED_DRAFT,
  );
  const [advancedApplied, setAdvancedApplied] = useState<CustomerAdvancedFilters>(
    EMPTY_CUSTOMER_ADVANCED_FILTERS,
  );
  const [advancedError, setAdvancedError] = useState<string | undefined>();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailState, setDetailState] = useState<CustomerDetailState>({ status: "idle" });
  const [query, setQuery] = useState("");
  const activeQuery = query.trim();
  const { status, customers, reload, begin } = useCustomers();
  const currencyContext = useContext(CurrencyContext);
  const detailCoordinator = useRef<ReturnType<typeof createCustomerDetailCoordinator> | null>(null);
  const searchController = useRef<CustomerSearchController | null>(null);
  const filterRef = useRef<CustomerFilter>("todos");
  const advancedFiltersRef = useRef<CustomerAdvancedFilters>(EMPTY_CUSTOMER_ADVANCED_FILTERS);
  filterRef.current = filter;
  advancedFiltersRef.current = advancedApplied;
  if (!detailCoordinator.current) {
    detailCoordinator.current = createCustomerDetailCoordinator(getCustomer);
  }
  if (!searchController.current) {
    searchController.current = createCustomerSearchController({
      begin,
      reload,
      buildQuery: (term) =>
        customerListRequest(term, filterRef.current, advancedFiltersRef.current),
    });
  }
  useEffect(() => {
    return () => {
      detailCoordinator.current?.invalidate();
      searchController.current?.dispose();
    };
  }, []);

  useEffect(() => {
    if (initialIntent !== "create-customer") return;
    setSelectedId(null);
    setDetailState({ status: "idle" });
    setCreateOpen(true);
    onIntentConsumed?.();
  }, [initialIntent, onIntentConsumed]);

  useEffect(() => {
    if (!initialCustomerId) return;
    setSelectedId(initialCustomerId);
    void detailCoordinator.current?.load(initialCustomerId, setDetailState).catch(() => undefined);
  }, [initialCustomerId]);

  const withBalance = customers.filter((customer) => customer.balance_minor > 0);
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const sixMonthsAgoKey = sixMonthsAgo.toISOString().slice(0, 10);
  const inactive = customers.filter(
    (customer) =>
      customer.last_purchase_date === null || customer.last_purchase_date <= sixMonthsAgoKey,
  );
  const visible = customers;
  const activeAdvancedCount = countCustomerAdvancedFilters(advancedApplied);
  const hasCustomerFilters = filter !== "todos" || activeAdvancedCount > 0;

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
    void reload(customerListRequest(term, filterRef.current, advancedFiltersRef.current));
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

  function changeFilter(next: CustomerFilter) {
    filterRef.current = next;
    setFilter(next);
    void searchController.current?.refresh();
  }

  function updateAdvancedDraft<Key extends keyof CustomerAdvancedFilterDraft>(
    key: Key,
    value: CustomerAdvancedFilterDraft[Key],
  ) {
    setAdvancedDraft((current) => ({ ...current, [key]: value }));
  }

  function applyAdvancedFilters() {
    const parsed = parseCustomerAdvancedFilters(advancedDraft);
    if ("error" in parsed) {
      setAdvancedError(parsed.error);
      return;
    }
    advancedFiltersRef.current = parsed.filters;
    setAdvancedApplied(parsed.filters);
    setAdvancedError(undefined);
    setAdvancedOpen(false);
    void searchController.current?.refresh();
  }

  function clearAdvancedFilters() {
    advancedFiltersRef.current = EMPTY_CUSTOMER_ADVANCED_FILTERS;
    setAdvancedApplied(EMPTY_CUSTOMER_ADVANCED_FILTERS);
    setAdvancedDraft(EMPTY_CUSTOMER_ADVANCED_DRAFT);
    setAdvancedError(undefined);
    void searchController.current?.refresh();
  }

  function cancelAdvancedFilters() {
    setAdvancedDraft(customerAdvancedDraftFromFilters(advancedApplied));
    setAdvancedError(undefined);
    setAdvancedOpen(false);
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
        onChange={(id) => changeFilter(id as CustomerFilter)}
        aria-label="Filtrar clientes"
      />

      <div className="customers-filter-toolbar">
        <Button
          size="sm"
          variant="secondary"
          aria-expanded={advancedOpen}
          aria-controls="customers-advanced-filters"
          onClick={() => setAdvancedOpen((open) => !open)}
        >
          Filtros avanzados{activeAdvancedCount > 0 ? ` (${activeAdvancedCount})` : ""}
        </Button>
        {activeAdvancedCount > 0 ? (
          <Badge tone="info">
            {activeAdvancedCount} {activeAdvancedCount === 1 ? "filtro activo" : "filtros activos"}
          </Badge>
        ) : null}
      </div>

      {advancedOpen ? (
        <section
          id="customers-advanced-filters"
          className="customers-advanced-filters"
          aria-labelledby="customers-advanced-filters-title"
        >
          <div className="customers-advanced-filters__header">
            <div>
              <h2 id="customers-advanced-filters-title">Filtros avanzados</h2>
              <p>Combina inactividad, gasto y pedidos para afinar la lista.</p>
            </div>
            <Button size="sm" variant="secondary" onClick={clearAdvancedFilters}>
              Limpiar
            </Button>
          </div>

          <fieldset className="customers-advanced-filters__segments">
            <legend>Inactividad</legend>
            <div role="group" aria-label="Filtro de inactividad">
              {ADVANCED_INACTIVITY_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={
                    advancedDraft.inactivity === option.value
                      ? "customers-filter-chip customers-filter-chip--active"
                      : "customers-filter-chip"
                  }
                  aria-pressed={advancedDraft.inactivity === option.value}
                  onClick={() => updateAdvancedDraft("inactivity", option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="customers-advanced-filters__inputs">
            {advancedDraft.inactivity === "custom" ? (
              <Input
                id="customers-inactive-before"
                label="Sin compras desde"
                type="date"
                value={advancedDraft.customBefore}
                onChange={(event) => updateAdvancedDraft("customBefore", event.target.value)}
              />
            ) : null}
            <Input
              id="customers-min-spend"
              label="Gasto mínimo (USD)"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              value={advancedDraft.minSpend}
              onChange={(event) => updateAdvancedDraft("minSpend", event.target.value)}
              placeholder="0.00"
            />
            <Input
              id="customers-min-orders"
              label="Pedidos mínimos"
              type="number"
              min="0"
              step="1"
              inputMode="numeric"
              value={advancedDraft.minOrders}
              onChange={(event) => updateAdvancedDraft("minOrders", event.target.value)}
              placeholder="0"
            />
          </div>

          {advancedError ? (
            <p className="customers-advanced-filters__error" role="alert">
              {advancedError}
            </p>
          ) : null}

          <div className="customers-advanced-filters__actions">
            <Button variant="secondary" onClick={cancelAdvancedFilters}>
              Cancelar
            </Button>
            <Button onClick={applyAdvancedFilters}>Aplicar filtros</Button>
          </div>
        </section>
      ) : null}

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

      <GoogleContactsImportPanel />

      <CustomersListPanel
        status={status}
        customers={visible}
        query={activeQuery}
        onRetry={() => reloadForQuery(activeQuery)}
        onSelect={selectCustomer}
        emptyMessage={
          hasCustomerFilters ? "No hay clientes que coincidan con estos filtros." : undefined
        }
        formatMoney={(minor) =>
          currencyContext ? currencyContext.formatMoney(minor / 100) : defaultFormatMoney(minor)
        }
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
