import { useCallback, useEffect, useRef, useState } from "react";

import { Badge, Button, Input, Modal, useToast } from "@publiex/ui";
import { ArrowLeft, FileText, Hash, Pencil, RefreshCw, RotateCcw, X } from "lucide-react";

import { mutationErrorMessage } from "../../app/mutation-guard";
import { closeQuote, getQuote, QuoteMutationError, renumberQuote, reopenQuote } from "./quotes-api";
import { convertQuoteToOrder, OrderMutationError } from "../orders/orders-api";
import { QuotePreview } from "./QuotePreview";
import { QuoteNumberDialog } from "./QuoteNumberDialog";
import { formatMinor, formatPriceMinor, isWebPendingReview } from "./quote-state";
import "./quote-detail.css";
import type { Quote } from "@publiex/api-contract";

interface QuoteDetailPageProps {
  quoteId: string;
  onBack: () => void;
  onEdit: () => void;
  onChanged: () => void;
}

function statusLabel(status: Quote["status"]): string {
  return status === "open" ? "Abierta" : status === "converted" ? "Convertida" : "Cerrada";
}

function statusTone(status: Quote["status"]): "warning" | "success" | "neutral" {
  return status === "open" ? "warning" : status === "converted" ? "success" : "neutral";
}

function sourceLabel(source: Quote["source"]): string {
  return source === "web" ? "Web" : "Administrativo";
}

export interface QuoteCloseDialogProps {
  readonly open: boolean;
  readonly reason: string;
  readonly saving: boolean;
  readonly onReasonChange: (reason: string) => void;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

function restoreQuoteCloseFocus(fallbackId?: string): void {
  if (typeof document === "undefined") return;
  const restore = () => {
    const target =
      document.getElementById("quote-close-trigger") ??
      (fallbackId ? document.getElementById(fallbackId) : null);
    target?.focus();
  };
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(restore);
  else restore();
}

export function QuoteCloseDialog({
  open,
  reason,
  saving,
  onReasonChange,
  onClose,
  onConfirm,
}: QuoteCloseDialogProps) {
  const closeDialog = () => {
    if (saving) return;
    onClose();
    restoreQuoteCloseFocus();
  };
  useEffect(() => {
    if (open) document.getElementById("close-reason")?.focus();
  }, [open]);
  return (
    <Modal
      open={open}
      onClose={closeDialog}
      title="Cerrar cotización"
      footer={
        <div className="quote-detail__close-actions">
          <Button variant="secondary" onClick={closeDialog} disabled={saving}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={saving}>
            {saving ? "Guardando…" : "Confirmar cierre"}
          </Button>
        </div>
      }
    >
      <p>Esta acción conserva la cotización y permite reabrirla después.</p>
      <Input
        id="close-reason"
        label="Razón (opcional)"
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        placeholder="Ej. Cliente no confirmó"
      />
    </Modal>
  );
}

export function QuoteDetailPage({ quoteId, onBack, onEdit, onChanged }: QuoteDetailPageProps) {
  const { toast } = useToast();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [converting, setConverting] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [renumberOpen, setRenumberOpen] = useState(false);
  const [renumberNumber, setRenumberNumber] = useState("");
  const [renumberReason, setRenumberReason] = useState("");
  const [renumberError, setRenumberError] = useState<string | null>(null);
  const [renumberSaving, setRenumberSaving] = useState(false);
  const loadSequence = useRef(0);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    if (!mounted.current) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getQuote(quoteId);
      if (mounted.current && requestId === loadSequence.current) setQuote(result);
    } catch {
      if (mounted.current && requestId === loadSequence.current)
        setError("No se pudo cargar la cotización.");
    } finally {
      if (mounted.current && requestId === loadSequence.current) setLoading(false);
    }
  }, [quoteId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      loadSequence.current += 1;
    };
  }, [load]);

  const finishMutation = (next: Quote, message: string) => {
    const wasClosing = closeOpen;
    setQuote(next);
    setCloseOpen(false);
    setReason("");
    if (wasClosing) restoreQuoteCloseFocus("quote-detail-title");
    toast(message, "success");
    onChanged();
  };

  const handleClose = async () => {
    if (!quote) return;
    setSaving(true);
    try {
      finishMutation(
        await closeQuote(quote.id, quote.revision, { reason: reason.trim() || null }),
        "Cotización cerrada.",
      );
    } catch (value) {
      const message =
        (value instanceof QuoteMutationError || value instanceof OrderMutationError) &&
        value.code === "REVISION_CONFLICT"
          ? "La cotización cambió. Actualiza la vista e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo cerrar la cotización.");
      toast(message, "warning");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async () => {
    if (!quote) return;
    setSaving(true);
    try {
      finishMutation(await reopenQuote(quote.id, quote.revision), "Cotización reabierta.");
    } catch (value) {
      const message =
        value instanceof QuoteMutationError && value.code === "REVISION_CONFLICT"
          ? "La cotización cambió. Actualiza la vista e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo reabrir la cotización.");
      toast(message, "warning");
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleConvert = async () => {
    if (!quote) return;
    setConverting(true);
    try {
      await convertQuoteToOrder(quote.id);
      toast("Cotización convertida en pedido.", "success");
      await load();
      onChanged();
    } catch (value) {
      toast(
        (value instanceof QuoteMutationError || value instanceof OrderMutationError) &&
          value.code === "REVISION_CONFLICT"
          ? "La cotización ya cambió o fue convertida. Actualiza la vista."
          : mutationErrorMessage(value, "No se pudo convertir la cotización."),
        "warning",
      );
    } finally {
      setConverting(false);
    }
  };

  const handleRenumber = async () => {
    if (!quote || renumberSaving) return;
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
      const updated = await renumberQuote(quote.id, quote.revision, {
        new_number: parsed,
        reason: renumberReason.trim(),
      });
      setQuote(updated);
      setRenumberOpen(false);
      toast(`Número cambiado a ${updated.document_number}.`, "success");
      onChanged();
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

  if (loading)
    return (
      <div className="page quote-detail">
        <section className="page__panel quote-detail__state">Cargando cotización…</section>
      </div>
    );
  if (error || !quote) {
    return (
      <div className="page quote-detail">
        <div className="quote-detail__top">
          <Button variant="secondary" onClick={onBack}>
            <ArrowLeft size={15} aria-hidden="true" /> Volver
          </Button>
        </div>
        <section className="page__panel quote-detail__state" role="alert">
          <p>{error ?? "Cotización no encontrada."}</p>
          <Button onClick={() => void load()}>
            <RefreshCw size={15} aria-hidden="true" /> Reintentar
          </Button>
        </section>
      </div>
    );
  }

  return (
    <div className="page quote-detail">
      <div className="quote-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" /> Volver
        </Button>
        <div className="quote-detail__badges">
          <Badge tone={statusTone(quote.status)}>{statusLabel(quote.status)}</Badge>
          {isWebPendingReview(quote) ? <Badge tone="info">Pendiente de revisión</Badge> : null}
          <span className="page__muted">Origen: {sourceLabel(quote.source)}</span>
          <span className="page__muted">Rev. {quote.revision}</span>
        </div>
      </div>

      <header className="page__header">
        <div className="page__heading">
          <h1 id="quote-detail-title" tabIndex={-1}>
            {quote.document_number}
          </h1>
          <p>
            {quote.business_date} · {quote.customer_name_snapshot ?? "Sin cliente asignado"}
          </p>
        </div>
        <div className="page__actions quote-detail__actions">
          <Button variant="secondary" onClick={() => setPreviewOpen(true)}>
            <FileText size={15} aria-hidden="true" /> Vista previa PDF
          </Button>
          <Button
            variant="secondary"
            onClick={() => {
              setRenumberOpen(true);
              setRenumberNumber("");
              setRenumberReason("");
              setRenumberError(null);
            }}
            disabled={renumberSaving}
          >
            <Hash size={15} aria-hidden="true" /> Cambiar número
          </Button>
          {quote.status === "open" ? (
            <Button variant="secondary" onClick={onEdit}>
              <Pencil size={15} aria-hidden="true" /> Editar
            </Button>
          ) : null}
          {quote.status === "open" ? (
            <Button variant="secondary" onClick={() => void handleConvert()} disabled={converting}>
              {converting ? "Convirtiendo…" : "Convertir en pedido"}
            </Button>
          ) : null}
          {quote.status === "open" ? (
            <Button id="quote-close-trigger" variant="danger" onClick={() => setCloseOpen(true)}>
              <X size={15} aria-hidden="true" /> Cerrar
            </Button>
          ) : null}
          {quote.status === "closed" ? (
            <Button variant="secondary" onClick={() => void handleReopen()} disabled={saving}>
              <RotateCcw size={15} aria-hidden="true" /> Reabrir
            </Button>
          ) : null}
        </div>
      </header>

      <QuoteCloseDialog
        open={closeOpen}
        reason={reason}
        saving={saving}
        onReasonChange={setReason}
        onClose={() => setCloseOpen(false)}
        onConfirm={() => void handleClose()}
      />

      <QuoteNumberDialog
        open={renumberOpen}
        quote={quote}
        newNumber={renumberNumber}
        reason={renumberReason}
        saving={renumberSaving}
        error={renumberError}
        onNewNumberChange={setRenumberNumber}
        onReasonChange={setRenumberReason}
        onClose={() => {
          if (renumberSaving) return;
          setRenumberOpen(false);
          setRenumberError(null);
        }}
        onConfirm={() => void handleRenumber()}
      />

      <QuotePreview open={previewOpen} onClose={() => setPreviewOpen(false)} quote={quote} />

      <div className="quote-detail__grid">
        <section
          className="page__panel quote-detail__section"
          aria-label="Productos de la cotización"
        >
          <div className="page__panel-head">
            <h2>Productos</h2>
            <span className="page__muted">
              {quote.items.length} {quote.items.length === 1 ? "línea" : "líneas"}
            </span>
          </div>
          <div className="quote-detail__table" role="table" aria-label="Líneas de cotización">
            <div className="quote-detail__table-head" role="row">
              <span>Producto</span>
              <span>Cantidad</span>
              <span>Precio</span>
              <span>Descuento</span>
              <span>Total</span>
            </div>
            {quote.items.map((item) => (
              <div className="quote-detail__table-row" role="row" key={item.id}>
                <div>
                  <strong>{item.product_name_snapshot}</strong>
                  <span>
                    {item.category_name_snapshot}
                    {item.variant_name_snapshot ? ` · ${item.variant_name_snapshot}` : ""}
                  </span>
                </div>
                <span>{item.quantity}</span>
                <span>{formatPriceMinor(item.applied_unit_price_minor)}</span>
                <span>
                  {formatMinor(
                    item.quantity_discount_total_minor +
                      item.manual_line_discount_total_minor +
                      item.allocated_general_discount_minor,
                    { zeroLabel: "money" },
                  )}
                </span>
                <strong>{formatMinor(item.line_total_minor, { zeroLabel: "money" })}</strong>
              </div>
            ))}
          </div>
        </section>

        <aside className="quote-detail__aside" aria-label="Resumen y datos de contacto">
          <section className="page__panel quote-detail__summary">
            <h2>Resumen</h2>
            <dl className="quote-detail__list">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatMinor(quote.items_subtotal_minor, { zeroLabel: "money" })}</dd>
              </div>
              <div>
                <dt>Descuento general</dt>
                <dd>{formatMinor(quote.general_discount_minor, { zeroLabel: "money" })}</dd>
              </div>
              <div>
                <dt>IVA</dt>
                <dd>{formatMinor(quote.tax_minor, { zeroLabel: "money" })}</dd>
              </div>
              <div className="quote-detail__grand-total">
                <dt>Total</dt>
                <dd>{formatMinor(quote.total_minor, { zeroLabel: "money" })}</dd>
              </div>
            </dl>
          </section>
          <section className="page__panel quote-detail__summary">
            <h2>Cliente y condiciones</h2>
            <dl className="quote-detail__list">
              <div>
                <dt>Nombre</dt>
                <dd>{quote.customer_name_snapshot ?? "Sin cliente asignado"}</dd>
              </div>
              {quote.contact_phone_snapshot ? (
                <div>
                  <dt>Teléfono</dt>
                  <dd>{quote.contact_phone_snapshot}</dd>
                </div>
              ) : null}
              {quote.contact_email_snapshot ? (
                <div>
                  <dt>Email</dt>
                  <dd>{quote.contact_email_snapshot}</dd>
                </div>
              ) : null}
              {quote.address_snapshot ? (
                <div>
                  <dt>Dirección</dt>
                  <dd>{quote.address_snapshot}</dd>
                </div>
              ) : null}
            </dl>
            {quote.payment_terms_snapshot ||
            quote.delivery_terms_snapshot ||
            quote.conditions_snapshot ||
            quote.notes ? (
              <div className="quote-detail__notes">
                {quote.payment_terms_snapshot ? (
                  <p>
                    <strong>Pago:</strong> {quote.payment_terms_snapshot}
                  </p>
                ) : null}
                {quote.delivery_terms_snapshot ? (
                  <p>
                    <strong>Entrega:</strong> {quote.delivery_terms_snapshot}
                  </p>
                ) : null}
                {quote.conditions_snapshot ? (
                  <p>
                    <strong>Condiciones:</strong> {quote.conditions_snapshot}
                  </p>
                ) : null}
                {quote.notes ? (
                  <p>
                    <strong>Notas:</strong> {quote.notes}
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>
        </aside>
      </div>
    </div>
  );
}
