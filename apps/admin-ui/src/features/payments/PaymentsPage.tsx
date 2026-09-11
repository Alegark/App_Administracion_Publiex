import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  PaymentCurrency,
  PaymentListItem,
  PaymentListQuery,
  PaymentMethod,
  PaymentPageResponse,
} from "@publiex/api-contract";
import { Badge, Button, Input, Select, Tabs } from "@publiex/ui";
import { ChevronLeft, ChevronRight, Plus, RefreshCw } from "lucide-react";

import { listPaymentMethods, listPayments } from "./payments-api";
import { formatPaymentAmount, formatPaymentDate } from "./payments-format";
import "./payments.css";

type CurrencyFilter = "all" | PaymentCurrency;

const PAGE_SIZE = 25;
const CURRENCY_FILTERS = [
  { id: "all", label: "Todas" },
  { id: "USD", label: "USD" },
  { id: "VES", label: "BsF" },
] as const;

interface PaymentsListContentProps {
  readonly page: PaymentPageResponse | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onPrevious: () => void;
  readonly onNext: () => void;
}

export function PaymentsListContent({
  page,
  loading,
  error,
  onRetry,
  onPrevious,
  onNext,
}: PaymentsListContentProps) {
  if (loading) {
    return (
      <section className="page__panel payments-state" role="status" aria-live="polite">
        <RefreshCw size={18} aria-hidden="true" />
        <span>Cargando pagos…</span>
      </section>
    );
  }

  if (error) {
    return (
      <section className="page__panel payments-state payments-state--error" role="alert">
        <p>{error}</p>
        <Button variant="secondary" onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" /> Reintentar
        </Button>
      </section>
    );
  }

  if (page === null) {
    return (
      <section className="page__panel payments-state" role="status" aria-live="polite">
        <RefreshCw size={18} aria-hidden="true" />
        <span>Cargando pagos…</span>
      </section>
    );
  }

  if (page.payments.length === 0) {
    return (
      <section className="page__panel payments-state" role="status">
        <h2>Todavía no hay pagos</h2>
        <p>Los pagos registrados aparecerán aquí cuando se confirme una operación.</p>
      </section>
    );
  }

  const currentPage = Math.floor(page.offset / page.limit) + 1;
  const totalPages = Math.max(1, Math.ceil(page.total / page.limit));
  const canGoPrevious = page.offset > 0;
  const canGoNext = page.offset + page.payments.length < page.total;

  return (
    <section className="page__panel payments-list-panel" aria-label="Lista de pagos">
      <div className="page__panel-head payments-list-panel__head">
        <div>
          <h2>Pagos registrados</h2>
          <p className="page__secondary">
            {page.total} {page.total === 1 ? "registro" : "registros"} según los filtros actuales
          </p>
        </div>
        <Badge tone="neutral">
          Página {currentPage} de {totalPages}
        </Badge>
      </div>

      <div className="data-list__head payments-list__row" aria-hidden="true">
        <span>Pago</span>
        <span>Pedido</span>
        <span>Cliente</span>
        <span>Monto</span>
        <span>Método</span>
      </div>
      <ul className="data-list payments-list">
        {page.payments.map((payment) => (
          <PaymentListRow key={payment.id} payment={payment} />
        ))}
      </ul>

      <nav className="payments-pagination" aria-label="Paginar pagos">
        <Button
          size="sm"
          variant="secondary"
          onClick={onPrevious}
          disabled={!canGoPrevious}
          aria-label="Página anterior"
        >
          <ChevronLeft size={16} aria-hidden="true" /> Anterior
        </Button>
        <span aria-live="polite">
          Página {currentPage} de {totalPages}
        </span>
        <Button
          size="sm"
          variant="secondary"
          onClick={onNext}
          disabled={!canGoNext}
          aria-label="Página siguiente"
        >
          Siguiente <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </nav>
    </section>
  );
}

function PaymentListRow({ payment }: { readonly payment: PaymentListItem }) {
  return (
    <li className="data-list__row payments-list__row">
      <div className="data-row__main" data-label="Pago">
        <strong>{payment.id}</strong>
        <span className="data-row__hint">{formatPaymentDate(payment.received_at)}</span>
      </div>
      <div className="data-row__cell" data-label="Pedido">
        <Badge tone="neutral">{payment.order_document_number}</Badge>
      </div>
      <div className="data-row__main" data-label="Cliente">
        <strong>{payment.customer_name_snapshot ?? "Sin cliente asignado"}</strong>
      </div>
      <div className="data-row__cell payments-list__money" data-label="Monto">
        <strong>{formatPaymentAmount(payment)}</strong>
      </div>
      <div className="data-row__cell" data-label="Método">
        {payment.method_label_snapshot}
      </div>
    </li>
  );
}

interface PaymentsPageProps {
  readonly onNavigate: (module: string) => void;
}

export function PaymentsPage({ onNavigate }: PaymentsPageProps) {
  const [page, setPage] = useState<PaymentPageResponse | null>(null);
  const [methods, setMethods] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyFilter>("all");
  const [methodFilter, setMethodFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [filterError, setFilterError] = useState<string | null>(null);
  const [query, setQuery] = useState<PaymentListQuery>({ limit: PAGE_SIZE, offset: 0 });
  const requestSequence = useRef(0);
  const mounted = useRef(true);

  const load = useCallback(async (nextQuery: PaymentListQuery) => {
    const requestId = ++requestSequence.current;
    if (!mounted.current) return;
    setLoading(true);
    setError(null);
    try {
      const result = await listPayments(nextQuery);
      if (mounted.current && requestId === requestSequence.current) setPage(result);
    } catch {
      if (mounted.current && requestId === requestSequence.current) {
        setPage(null);
        setError("No se pudieron cargar los pagos.");
      }
    } finally {
      if (mounted.current && requestId === requestSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load(query);
    return () => {
      mounted.current = false;
      requestSequence.current += 1;
    };
  }, [load, query]);

  useEffect(() => {
    let active = true;
    void listPaymentMethods()
      .then((result) => {
        if (active) setMethods(result.filter((method) => method.is_active));
      })
      .catch(() => {
        if (active) setMethods([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const visibleMethods = useMemo(
    () =>
      methods.filter((method) => currencyFilter === "all" || method.currency === currencyFilter),
    [currencyFilter, methods],
  );

  const applyFilters = () => {
    if (dateFrom && dateTo && dateFrom > dateTo) {
      setFilterError("La fecha inicial no puede ser posterior a la fecha final.");
      return;
    }
    setFilterError(null);
    setQuery({
      ...(currencyFilter === "all" ? {} : { currency: currencyFilter }),
      ...(methodFilter ? { method_code: methodFilter } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
      limit: PAGE_SIZE,
      offset: 0,
    });
  };

  const clearFilters = () => {
    setCurrencyFilter("all");
    setMethodFilter("");
    setDateFrom("");
    setDateTo("");
    setFilterError(null);
    setQuery({ limit: PAGE_SIZE, offset: 0 });
  };

  const setCurrency = (value: string) => {
    const next = value as CurrencyFilter;
    setCurrencyFilter(next);
    if (
      next !== "all" &&
      methodFilter &&
      !methods.some((method) => method.code === methodFilter && method.currency === next)
    ) {
      setMethodFilter("");
    }
  };

  const retry = () => void load(query);
  const previous = () => {
    if (query.offset === 0) return;
    setQuery({ ...query, offset: Math.max(0, query.offset - query.limit) });
  };
  const next = () => {
    if (!page || query.offset + page.payments.length >= page.total) return;
    setQuery({ ...query, offset: query.offset + query.limit });
  };
  const totalLabel = page?.total ?? 0;

  return (
    <div className="page payments-page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Pagos</h1>
          <p>
            {totalLabel} {totalLabel === 1 ? "registro" : "registros"} encontrados
          </p>
        </div>
        <div className="page__actions">
          <Button onClick={() => onNavigate("Pedidos")}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> Registrar pago
          </Button>
        </div>
      </header>

      <div className="payments-filters" role="search" aria-label="Filtrar pagos">
        <Tabs
          tabs={CURRENCY_FILTERS}
          value={currencyFilter}
          onChange={setCurrency}
          aria-label="Filtrar pagos por moneda"
          className="payments-filters__currency"
        />
        <div className="payments-filters__fields">
          <Select
            label="Método de pago"
            value={methodFilter}
            onChange={(event) => setMethodFilter(event.target.value)}
          >
            <option value="">Todos los métodos</option>
            {visibleMethods.map((method) => (
              <option key={method.code} value={method.code}>
                {method.label}
              </option>
            ))}
          </Select>
          <Input
            label="Desde"
            type="date"
            value={dateFrom}
            max={dateTo || undefined}
            onChange={(event) => setDateFrom(event.target.value)}
          />
          <Input
            label="Hasta"
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(event) => setDateTo(event.target.value)}
          />
          <div className="payments-filters__actions">
            <Button size="sm" onClick={applyFilters}>
              Aplicar
            </Button>
            <Button size="sm" variant="secondary" onClick={clearFilters}>
              Limpiar
            </Button>
          </div>
        </div>
        {filterError ? (
          <p className="payments-filters__error" role="alert">
            {filterError}
          </p>
        ) : null}
      </div>

      <PaymentsListContent
        page={page}
        loading={loading}
        error={error}
        onRetry={retry}
        onPrevious={previous}
        onNext={next}
      />
    </div>
  );
}
