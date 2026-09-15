import { useCallback, useEffect, useRef, useState } from "react";

import { Badge, Button, EmptyState, SearchInput, Tabs, useToast } from "@publiex/ui";
import type { MenuItem } from "@publiex/ui";
import { ArrowRightLeft, Eye, FileText, Hash, Pencil, Plus, RefreshCw, X } from "lucide-react";
import type { QuoteSummary } from "@publiex/api-contract";

import { closeQuote, listQuotes, QuoteMutationError, renumberQuote } from "./quotes-api";
import { convertQuoteToOrder, OrderMutationError } from "../orders/orders-api";
import { mutationErrorMessage } from "../../app/mutation-guard";
import { QuoteDetailPage } from "./QuoteDetailPage";
import { QuoteEditorPage } from "./QuoteEditorPage";
import { QuoteNumberDialog } from "./QuoteNumberDialog";
import { OperationalListActions } from "../../components/OperationalListActions";
import {
  filterQuoteSummaries,
  isQuoteStale,
  isWebPendingReview,
  type QuoteFilter,
} from "./quote-state";
import { formatMinor } from "./quote-state";
import { quoteCreatedFrom } from "./quote-list-window";
import "./quotes.css";

interface QuotesPageProps {
  onNavigate: (module: string) => void;
  readonly initialQuoteId?: string | null;
}

const FILTERS = [
  { id: "open", label: "Abiertas" },
  { id: "web_pending", label: "Web pendientes" },
  { id: "converted", label: "Convertidas" },
  { id: "closed", label: "Cerradas" },
  { id: "all", label: "Todas" },
] as const;

const quoteStatusLabel: Record<QuoteSummary["status"], string> = {
  open: "Abierta",
  converted: "Convertida",
  closed: "Cerrada",
};

function statusLabel(status: QuoteSummary["status"]): string {
  return quoteStatusLabel[status];
}

function statusTone(status: QuoteSummary["status"]): "warning" | "success" | "neutral" {
  return status === "open" ? "warning" : status === "converted" ? "success" : "neutral";
}

function sourceLabel(source: QuoteSummary["source"]): string {
  return source === "web" ? "Web" : "Administrativo";
}

export interface QuoteListContentProps {
  readonly quotes: readonly QuoteSummary[];
  readonly filter: QuoteFilter;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onSelect: (id: string) => void;
  readonly onEdit: (id: string) => void;
  readonly onConvert?: (quote: QuoteSummary) => void;
  readonly onClose?: (quote: QuoteSummary) => void;
  readonly onRenumber?: (quote: QuoteSummary) => void;
  readonly mutatingId?: string | null;
}

function quoteMenuItems(
  quote: QuoteSummary,
  onSelect: (id: string) => void,
  onEdit: (id: string) => void,
  onClose?: (quote: QuoteSummary) => void,
  onRenumber?: (quote: QuoteSummary) => void,
): MenuItem[] {
  const items: MenuItem[] = [];
  if (quote.status === "open") {
    items.push(
      {
        label: "Ver",
        icon: <Eye size={16} aria-hidden="true" />,
        onSelect: () => onSelect(quote.id),
      },
      {
        label: "Editar",
        icon: <Pencil size={16} aria-hidden="true" />,
        onSelect: () => onEdit(quote.id),
      },
    );
    if (onClose) {
      items.push({
        label: "Cerrar",
        icon: <X size={16} aria-hidden="true" />,
        danger: true,
        separatorBefore: true,
        onSelect: () => onClose(quote),
      });
    }
  }
  if (onRenumber) {
    items.push({
      label: "Cambiar número",
      icon: <Hash size={16} aria-hidden="true" />,
      separatorBefore: items.length > 0,
      onSelect: () => onRenumber(quote),
    });
  }
  return items;
}

export function QuoteListContent({
  quotes,
  filter,
  loading,
  error,
  onRetry,
  onCreate,
  onSelect,
  onEdit,
  onConvert,
  onClose,
  onRenumber,
  mutatingId = null,
}: QuoteListContentProps) {
  const visible = filterQuoteSummaries(quotes, filter);
  if (loading) {
    return (
      <section className="page__panel quotes-state" role="status">
        Cargando cotizaciones…
      </section>
    );
  }
  if (error) {
    return (
      <section className="page__panel quotes-state" role="alert">
        <p>{error}</p>
        <Button onClick={onRetry}>Reintentar</Button>
      </section>
    );
  }
  if (visible.length === 0) {
    return (
      <section className="page__panel quotes-state">
        <EmptyState
          title={
            filter === "all" ? "Aún no hay cotizaciones" : "No hay cotizaciones en este estado"
          }
          description="Las cotizaciones guardadas aparecerán aquí."
          action={
            <Button onClick={onCreate}>
              <Plus size={15} aria-hidden="true" /> Crear cotización
            </Button>
          }
        />
      </section>
    );
  }
  return (
    <div className="operational-list-container">
      <section className="page__panel quotes-list-panel" aria-label="Lista de cotizaciones">
        <div className="data-list__head quotes-list__row" aria-hidden="true">
          <span>Documento y cliente</span>
          <span>Estado</span>
          <span>Importe</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {visible.map((quote) => (
            <li key={quote.id} className="data-list__row quotes-list__row">
              <div
                className="data-row__main operational-list__document"
                data-label="Documento y cliente"
              >
                <div className="operational-list__document-heading">
                  <strong>{quote.document_number}</strong>
                  <span className="data-row__hint">Cotización</span>
                </div>
                <span className="operational-list__document-customer">
                  {quote.customer_name_snapshot?.trim() || "Sin cliente asignado"}
                </span>
                <span className="operational-list__document-meta">
                  {quote.business_date} · {quote.item_count}{" "}
                  {quote.item_count === 1 ? "línea" : "líneas"} · Rev. {quote.revision} · Origen:{" "}
                  {sourceLabel(quote.source)}
                </span>
              </div>
              <div className="data-row__cell quotes-list__status" data-label="Estado">
                <div className="quotes-list__badges">
                  <Badge tone={statusTone(quote.status)}>{statusLabel(quote.status)}</Badge>
                  {isWebPendingReview(quote) ? (
                    <Badge tone="info">Web · Pendiente de revisión</Badge>
                  ) : null}
                </div>
              </div>
              <div className="data-row__main quotes-list__money" data-label="Importe">
                <span className="operational-list__money-total">
                  <span>Total</span>
                  <strong>{formatMinor(quote.total_minor)}</strong>
                </span>
              </div>
              <div className="data-row__actions" data-label="Acciones">
                <OperationalListActions
                  menuLabel={`Más acciones de la cotización ${quote.document_number}`}
                  menuItems={quoteMenuItems(quote, onSelect, onEdit, onClose, onRenumber)}
                  primary={
                    <>
                      {quote.status !== "open" ? (
                        <Button
                          className="operational-list__view"
                          size="sm"
                          variant="secondary"
                          onClick={() => onSelect(quote.id)}
                        >
                          <Eye size={14} aria-hidden="true" /> Ver
                        </Button>
                      ) : null}
                      {quote.status === "open" && onConvert ? (
                        <Button
                          className="operational-list__next"
                          size="sm"
                          variant="secondary"
                          onClick={() => onConvert(quote)}
                          disabled={mutatingId === quote.id}
                        >
                          <ArrowRightLeft size={14} aria-hidden="true" />
                          {mutatingId === quote.id ? "Pasando…" : "Pasar a pedido"}
                        </Button>
                      ) : null}
                    </>
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function QuotesPage({ onNavigate, initialQuoteId = null }: QuotesPageProps) {
  const { toast } = useToast();
  const [filter, setFilter] = useState<QuoteFilter>("open");
  const [search, setSearch] = useState("");
  const [showOlder, setShowOlder] = useState(false);
  const [recentCreatedFrom] = useState(() => quoteCreatedFrom());
  const [quotes, setQuotes] = useState<QuoteSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutatingQuoteId, setMutatingQuoteId] = useState<string | null>(null);
  const [renumberingQuote, setRenumberingQuote] = useState<QuoteSummary | null>(null);
  const [renumberNumber, setRenumberNumber] = useState("");
  const [renumberReason, setRenumberReason] = useState("");
  const [renumberError, setRenumberError] = useState<string | null>(null);
  const [renumberSaving, setRenumberSaving] = useState(false);
  const loadSequence = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError(null);
    try {
      const result = await listQuotes({
        q: search.trim() || undefined,
        createdFrom: showOlder ? undefined : recentCreatedFrom,
      });
      if (requestId === loadSequence.current) setQuotes(result);
    } catch {
      if (requestId === loadSequence.current) setError("No se pudieron cargar las cotizaciones.");
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, [recentCreatedFrom, search, showOlder]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (initialQuoteId) setSelectedId(initialQuoteId);
  }, [initialQuoteId]);

  const handleConvert = async (quote: QuoteSummary) => {
    if (mutatingQuoteId) return;
    setMutatingQuoteId(quote.id);
    try {
      await convertQuoteToOrder(quote.id);
      toast("Cotización convertida en pedido.", "success");
      await load();
    } catch (value) {
      toast(
        (value instanceof QuoteMutationError || value instanceof OrderMutationError) &&
          value.code === "REVISION_CONFLICT"
          ? "La cotización ya cambió o fue convertida. Actualiza la vista."
          : mutationErrorMessage(value, "No se pudo convertir la cotización."),
        "warning",
      );
    } finally {
      setMutatingQuoteId(null);
    }
  };

  const handleClose = async (quote: QuoteSummary) => {
    if (mutatingQuoteId) return;
    if (!window.confirm(`¿Cerrar la cotización ${quote.document_number}?`)) return;
    setMutatingQuoteId(quote.id);
    try {
      await closeQuote(quote.id, quote.revision, { reason: null });
      toast("Cotización cerrada.", "success");
      await load();
    } catch (value) {
      toast(
        (value instanceof QuoteMutationError || value instanceof OrderMutationError) &&
          value.code === "REVISION_CONFLICT"
          ? "La cotización cambió. Actualiza la vista e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo cerrar la cotización."),
        "warning",
      );
      await load();
    } finally {
      setMutatingQuoteId(null);
    }
  };

  const handleRenumberOpen = (quote: QuoteSummary) => {
    if (renumberSaving) return;
    setRenumberingQuote(quote);
    setRenumberNumber("");
    setRenumberReason("");
    setRenumberError(null);
  };

  const handleRenumber = async () => {
    if (!renumberingQuote || renumberSaving) return;
    const parsed = /^\d+$/u.test(renumberNumber) ? Number(renumberNumber) : NaN;
    if (!Number.isSafeInteger(parsed) || parsed <= 0 || parsed >= Number.MAX_SAFE_INTEGER) {
      setRenumberError("Escribe un número entero positivo.");
      return;
    }
    if (!renumberReason.trim()) {
      setRenumberError("La razón es obligatoria.");
      return;
    }
    setRenumberSaving(true);
    setRenumberError(null);
    try {
      const updated = await renumberQuote(renumberingQuote.id, renumberingQuote.revision, {
        new_number: parsed,
        reason: renumberReason.trim(),
      });
      toast(
        `Número cambiado: ${renumberingQuote.document_number} → ${updated.document_number}.`,
        "success",
      );
      setRenumberingQuote(null);
      await load();
    } catch (value) {
      if (value instanceof QuoteMutationError && value.code === "DOCUMENT_NUMBER_CONFLICT") {
        setRenumberError("Ese número ya está reservado. Elige otro.");
      } else if (value instanceof QuoteMutationError && value.code === "REVISION_CONFLICT") {
        setRenumberError("La cotización cambió. Actualiza la vista e inténtalo de nuevo.");
        await load();
      } else {
        setRenumberError(mutationErrorMessage(value, "No se pudo cambiar el número."));
      }
    } finally {
      setRenumberSaving(false);
    }
  };

  const today = new Date().toISOString().slice(0, 10);
  const staleCount = quotes.filter((quote) => isQuoteStale(quote, today)).length;
  const openCount = quotes.filter((quote) => quote.status === "open").length;

  if (editingId) {
    return (
      <QuoteEditorPage
        mode="edit"
        quoteId={editingId}
        onBack={() => setEditingId(null)}
        onSaved={() => {
          setEditingId(null);
          setSelectedId(editingId);
          void load();
          toast("Cotización actualizada.", "success");
        }}
      />
    );
  }

  if (selectedId) {
    return (
      <QuoteDetailPage
        quoteId={selectedId}
        onBack={() => setSelectedId(null)}
        onEdit={() => setEditingId(selectedId)}
        onChanged={() => void load()}
      />
    );
  }

  return (
    <div className="page quotes-page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Cotizaciones</h1>
          <p>
            {openCount} abiertas · {showOlder ? "todas las fechas" : "últimos 30 días"}
          </p>
        </div>
        <div className="page__actions">
          <Button variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw size={16} aria-hidden="true" /> Actualizar
          </Button>
          <Button onClick={() => onNavigate("Nueva cotizacion")}>
            <Plus size={16} aria-hidden="true" /> Nueva cotización
          </Button>
        </div>
      </header>

      {staleCount > 0 ? (
        <section className="page__panel quotes-alert" role="status">
          <span className="quotes-alert__text">
            <FileText size={16} aria-hidden="true" /> {staleCount} cotizaciones abiertas llevan +3
            días
          </span>
          <Button size="sm" variant="secondary" onClick={() => setFilter("open")}>
            Revisar
          </Button>
        </section>
      ) : null}

      <Tabs
        tabs={FILTERS}
        value={filter}
        onChange={(value) => setFilter(value as QuoteFilter)}
        aria-label="Filtrar cotizaciones"
      />

      <div className="quotes-filter-toolbar">
        <div className="quotes-search" role="search">
          <SearchInput
            placeholder="Buscar por número, cliente, teléfono o correo"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            onClear={() => setSearch("")}
            maxLength={100}
            aria-label="Buscar cotizaciones"
          />
        </div>
        <Button
          size="sm"
          variant="secondary"
          type="button"
          aria-pressed={showOlder}
          onClick={() => setShowOlder((current) => !current)}
        >
          {showOlder ? "Mostrar últimos 30 días" : "Mostrar anteriores"}
        </Button>
      </div>
      <p className="quotes-scope-note" role="status" aria-live="polite">
        {showOlder
          ? "Mostrando cotizaciones de cualquier fecha."
          : "Mostrando cotizaciones creadas en los últimos 30 días. Las anteriores siguen disponibles."}
      </p>

      <QuoteListContent
        quotes={quotes}
        filter={filter}
        loading={loading}
        error={error}
        onRetry={() => void load()}
        onCreate={() => onNavigate("Nueva cotizacion")}
        onSelect={setSelectedId}
        onEdit={setEditingId}
        onConvert={(quote) => void handleConvert(quote)}
        onClose={(quote) => void handleClose(quote)}
        onRenumber={handleRenumberOpen}
        mutatingId={mutatingQuoteId}
      />
      {renumberingQuote ? (
        <QuoteNumberDialog
          open
          quote={renumberingQuote}
          newNumber={renumberNumber}
          reason={renumberReason}
          saving={renumberSaving}
          error={renumberError}
          onNewNumberChange={setRenumberNumber}
          onReasonChange={setRenumberReason}
          onClose={() => {
            if (renumberSaving) return;
            setRenumberingQuote(null);
            setRenumberError(null);
          }}
          onConfirm={() => void handleRenumber()}
        />
      ) : null}
    </div>
  );
}
