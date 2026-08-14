import { useState } from "react";

import { Badge, Button, Menu, Tabs, useToast } from "@publiex/ui";
import { ArrowRightLeft, Eye, FileText, MoreHorizontal, Plus, X } from "lucide-react";

import { quoteStatusLabel, quoteStatusTone, quotes } from "./quotes-data";
import { QuoteDetailPage } from "./QuoteDetailPage";
import { MoneyText } from "../../app/currency";
import "./quotes.css";

type QuoteFilter = "abierta" | "convertida" | "cerrada" | "todos";

interface QuotesPageProps {
  onNavigate: (module: string) => void;
}

const FILTERS = [
  { id: "abierta", label: "Abiertas" },
  { id: "convertida", label: "Convertidas" },
  { id: "cerrada", label: "Cerradas" },
  { id: "todos", label: "Todas" },
] as const;

export function QuotesPage({ onNavigate }: QuotesPageProps) {
  const { toast } = useToast();
  const [filter, setFilter] = useState<QuoteFilter>("abierta");
  const [quotesState, setQuotesState] = useState(quotes);
  const [selectedQuote, setSelectedQuote] = useState<string | null>(null);

  const openQuotes = quotesState.filter((quote) => quote.status === "abierta");
  const staleQuotes = openQuotes.filter((quote) => quote.ageDays >= 3);
  const visible =
    filter === "todos" ? quotesState : quotesState.filter((quote) => quote.status === filter);

  const convertQuote = (id: string) => {
    setQuotesState((current) =>
      current.map((quote) => (quote.id === id ? { ...quote, status: "convertida" } : quote)),
    );
    toast(`Cotización ${id} convertida en pedido.`, "success");
  };

  const closeQuote = (id: string) => {
    setQuotesState((current) =>
      current.map((quote) => (quote.id === id ? { ...quote, status: "cerrada" } : quote)),
    );
    toast(`Cotización ${id} cerrada.`, "info");
  };

  if (selectedQuote) {
    const quote = quotesState.find((item) => item.id === selectedQuote);
    if (quote) {
      return (
        <QuoteDetailPage
          quote={quote}
          onBack={() => setSelectedQuote(null)}
          onConvert={convertQuote}
          onClose={closeQuote}
          onNavigate={onNavigate}
        />
      );
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Cotizaciones</h1>
          <p>
            {openQuotes.length} abiertas · {staleQuotes.length} llevan +3 días
          </p>
        </div>
        <div className="page__actions">
          <Button onClick={() => onNavigate("Nueva cotizacion")}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nueva cotización
          </Button>
        </div>
      </header>

      {staleQuotes.length > 0 ? (
        <section className="page__panel quotes-alert">
          <span className="quotes-alert__text">
            <FileText size={16} aria-hidden="true" />
            {staleQuotes.length} cotizaciones llevan +3 días abiertas
          </span>
          <Button size="sm" variant="secondary" onClick={() => setFilter("abierta")}>
            Revisar
          </Button>
        </section>
      ) : null}

      <Tabs
        tabs={FILTERS}
        value={filter}
        onChange={(id) => setFilter(id as QuoteFilter)}
        aria-label="Filtrar cotizaciones"
      />

      <section className="page__panel" aria-label="Lista de cotizaciones">
        <div className="data-list__head quotes-list__row" aria-hidden="true">
          <span>Cotización</span>
          <span>Cliente</span>
          <span>Total</span>
          <span>Estado</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {visible.map((quote) => (
            <li key={quote.id} className="data-list__row quotes-list__row">
              <div className="data-row__main">
                <strong>{quote.id}</strong>
                <span className="data-row__hint">{quote.created}</span>
              </div>
              <div className="data-row__main">
                <strong>{quote.customer}</strong>
                <span className="data-row__hint">
                  {quote.ageDays} {quote.ageDays === 1 ? "día" : "días"} abierta
                </span>
              </div>
              <div className="data-row__cell">
                <strong>
                  <MoneyText value={quote.total} />
                </strong>
              </div>
              <div className="data-row__cell">
                <Badge tone={quoteStatusTone[quote.status]}>{quoteStatusLabel[quote.status]}</Badge>
              </div>
              <div className="data-row__actions">
                <Button
                  size="sm"
                  variant="secondary"
                  className="quotes-list__view"
                  onClick={() => setSelectedQuote(quote.id)}
                >
                  <Eye size={14} aria-hidden="true" />
                  Ver
                </Button>
                {quote.status === "abierta" ? (
                  <Menu
                    label={`Acciones para ${quote.id}`}
                    trigger={<MoreHorizontal size={16} aria-hidden="true" />}
                    items={[
                      {
                        label: "Convertir en pedido",
                        icon: <ArrowRightLeft size={15} aria-hidden="true" />,
                        onSelect: () => {
                          convertQuote(quote.id);
                          setFilter("todos");
                        },
                      },
                      {
                        label: "Cerrar cotización",
                        icon: <X size={15} aria-hidden="true" />,
                        onSelect: () => {
                          closeQuote(quote.id);
                          setFilter("todos");
                        },
                        danger: true,
                      },
                    ]}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
