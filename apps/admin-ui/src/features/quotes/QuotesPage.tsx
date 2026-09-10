import { useCallback, useEffect, useState } from "react";

import { Badge, Button, EmptyState, Tabs, useToast } from "@publiex/ui";
import { ArrowRightLeft, Eye, FileText, Pencil, Plus, RefreshCw, X } from "lucide-react";
import type { QuoteSummary } from "@publiex/api-contract";

import { closeQuote, listQuotes, QuoteMutationError } from "./quotes-api";
import { convertQuoteToOrder, OrderMutationError } from "../orders/orders-api";
import { mutationErrorMessage } from "../../app/mutation-guard";
import { QuoteDetailPage } from "./QuoteDetailPage";
import { QuoteEditorPage } from "./QuoteEditorPage";
import { filterQuoteSummaries, isQuoteStale, type QuoteFilter } from "./quote-state";
import { formatMinor } from "./quote-state";
import "./quotes.css";

interface QuotesPageProps {
  onNavigate: (module: string) => void;
  readonly initialQuoteId?: string | null;
}

const FILTERS = [
  { id: "open", label: "Abiertas" },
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
  readonly mutatingId?: string | null;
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
    <section className="page__panel quotes-list-panel" aria-label="Lista de cotizaciones">
      <div className="data-list__head quotes-list__row" aria-hidden="true">
        <span>Documento</span>
        <span>Fecha</span>
        <span>Cliente</span>
        <span>Productos</span>
        <span>Total</span>
        <span>Estado</span>
        <span>Acciones</span>
      </div>
      <ul className="data-list">
        {visible.map((quote) => (
          <li key={quote.id} className="data-list__row quotes-list__row">
            <div className="data-row__main" data-label="Documento">
              <strong>{quote.document_number}</strong>
              <span className="data-row__hint">Rev. {quote.revision}</span>
            </div>
            <div className="data-row__cell" data-label="Fecha">
              {quote.business_date}
            </div>
            <div className="data-row__cell quotes-list__customer" data-label="Cliente">
              {quote.customer_name_snapshot?.trim() || "Pendiente por escoger"}
            </div>
            <div className="data-row__cell" data-label="Productos">
              {quote.item_count}
            </div>
            <div className="data-row__cell quotes-list__money" data-label="Total">
              {formatMinor(quote.total_minor)}
            </div>
            <div className="data-row__cell" data-label="Estado">
              <Badge tone={statusTone(quote.status)}>{statusLabel(quote.status)}</Badge>
            </div>
            <div className="data-row__actions" data-label="Acciones">
              <Button size="sm" variant="secondary" onClick={() => onSelect(quote.id)}>
                <Eye size={14} aria-hidden="true" /> Ver
              </Button>
              {quote.status === "open" ? (
                <Button size="sm" variant="secondary" onClick={() => onEdit(quote.id)}>
                  <Pencil size={14} aria-hidden="true" /> Editar
                </Button>
              ) : null}
              {quote.status === "open" && onConvert ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => onConvert(quote)}
                  disabled={mutatingId === quote.id}
                >
                  <ArrowRightLeft size={14} aria-hidden="true" />
                  {mutatingId === quote.id ? "Pasando…" : "Pasar a pedido"}
                </Button>
              ) : null}
              {quote.status === "open" && onClose ? (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => onClose(quote)}
                  disabled={mutatingId === quote.id}
                >
                  <X size={14} aria-hidden="true" /> Cerrar
                </Button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function QuotesPage({ onNavigate, initialQuoteId = null }: QuotesPageProps) {
  const { toast } = useToast();
  const [filter, setFilter] = useState<QuoteFilter>("open");
  const [quotes, setQuotes] = useState<QuoteSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mutatingQuoteId, setMutatingQuoteId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setQuotes(await listQuotes());
    } catch {
      setError("No se pudieron cargar las cotizaciones.");
    } finally {
      setLoading(false);
    }
  }, []);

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

  const today = new Date().toISOString().slice(0, 10);
  const staleCount = quotes.filter((quote) => isQuoteStale(quote, today)).length;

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
          <p>{quotes.filter((quote) => quote.status === "open").length} abiertas</p>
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
        mutatingId={mutatingQuoteId}
      />
    </div>
  );
}
