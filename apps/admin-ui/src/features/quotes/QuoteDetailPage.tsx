import { useState } from "react";

import { Badge, Button, useToast } from "@publiex/ui";
import { ArrowLeft, ArrowRightLeft, CheckCircle2, FileText, MessageCircle, X } from "lucide-react";

import { MoneyText } from "../../app/currency";
import type { QuoteRow } from "./quotes-data";
import { quoteStatusLabel, quoteStatusTone } from "./quotes-data";
import "./quote-detail.css";

interface QuoteDetailPageProps {
  quote: QuoteRow;
  onBack: () => void;
  onConvert: (id: string) => void;
  onClose: (id: string) => void;
  onNavigate: (module: string) => void;
}

export function QuoteDetailPage({
  quote,
  onBack,
  onConvert,
  onClose,
  onNavigate,
}: QuoteDetailPageProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState(quote.status);

  const total = quote.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);

  const convert = () => {
    setStatus("convertida");
    onConvert(quote.id);
    toast(`Cotización ${quote.id} convertida en pedido.`, "success");
    onBack();
  };

  const close = () => {
    setStatus("cerrada");
    onClose(quote.id);
    toast(`Cotización ${quote.id} cerrada.`, "info");
    onBack();
  };

  return (
    <div className="page quote-detail">
      <div className="quote-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Volver
        </Button>
        <div className="quote-detail__badges">
          <Badge tone={quoteStatusTone[status]}>{quoteStatusLabel[status]}</Badge>
          {status === "abierta" ? (
            <Badge tone="warning">
              Abierta hace {quote.ageDays} {quote.ageDays === 1 ? "día" : "días"}
            </Badge>
          ) : null}
        </div>
      </div>

      <header className="page__header">
        <div className="page__heading">
          <h1>{quote.id}</h1>
          <p>
            {quote.created} · {quote.customer}
          </p>
        </div>
        <div className="page__actions quote-detail__actions">
          <Button
            variant="secondary"
            onClick={() => toast("Abriendo WhatsApp (demo local).", "info")}
          >
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </Button>
          <Button
            variant="secondary"
            onClick={() => toast("Generando PDF del presupuesto (demo local).", "info")}
          >
            <FileText size={15} aria-hidden="true" />
            PDF
          </Button>
        </div>
      </header>

      <div className="quote-detail__grid">
        <section
          className="page__panel quote-detail__section"
          aria-label="Productos de la cotización"
        >
          <div className="page__panel-head">
            <h2>Productos</h2>
            <Badge tone="neutral">
              {quote.lines.length} {quote.lines.length === 1 ? "línea" : "líneas"}
            </Badge>
          </div>
          <ul className="quote-detail__lines">
            {quote.lines.map((line) => (
              <li key={line.name} className="quote-detail__line">
                <div className="data-row__main">
                  <strong>{line.name}</strong>
                  <span>{line.category}</span>
                </div>
                <span className="quote-detail__qty">× {line.quantity}</span>
                <strong className="quote-detail__line-total">
                  <MoneyText value={line.unitPrice * line.quantity} />
                </strong>
              </li>
            ))}
          </ul>
        </section>

        <aside className="quote-detail__aside" aria-label="Resumen y acciones">
          <section className="page__panel quote-detail__summary">
            <h2>Resumen</h2>
            <dl className="quote-detail__list">
              <div>
                <dt>Total</dt>
                <dd>
                  <MoneyText value={total} />
                </dd>
              </div>
              <div>
                <dt>Cliente</dt>
                <dd>{quote.customer}</dd>
              </div>
              <div>
                <dt>Edad</dt>
                <dd>
                  {quote.ageDays} {quote.ageDays === 1 ? "día" : "días"}
                </dd>
              </div>
            </dl>
            <div className="quote-detail__summary-actions">
              {status === "abierta" ? (
                <>
                  <Button onClick={convert}>
                    <ArrowRightLeft size={15} aria-hidden="true" />
                    Convertir en pedido
                  </Button>
                  <Button variant="danger" onClick={close}>
                    <X size={15} aria-hidden="true" />
                    Cerrar cotización
                  </Button>
                </>
              ) : (
                <Button variant="secondary" onClick={() => onNavigate("Cotizaciones")}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  Ver cotizaciones
                </Button>
              )}
              <Button variant="secondary" onClick={() => onNavigate("Clientes")}>
                Ver cliente
              </Button>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
