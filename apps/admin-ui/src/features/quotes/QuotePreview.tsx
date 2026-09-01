import { useEffect, useState } from "react";

import type { Quote } from "@publiex/api-contract";
import { normalizeCustomerPhone } from "@publiex/api-contract";
import { Button, Modal } from "@publiex/ui";
import { Download, Mail, MessageCircle, Printer, X } from "lucide-react";

import { formatMinor, formatPriceMinor } from "./quote-state";
import { buildQuotePdf, downloadQuotePdf } from "./quote-pdf";
import { QuoteReferenceImages, type QuoteReferenceImageSelection } from "./QuoteReferenceImages";
import type { QuotePdfOptions } from "./quote-pdf";
import { uploadDocumentPdf } from "../documents/document-files-api";
import { DocumentFilesPanel } from "../documents/DocumentFilesPanel";
import logoUrl from "../../assets/logo-publiex.png";
import "../orders/receipt-preview.css";

interface QuotePreviewProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly quote: Quote;
}

function statusLabel(status: Quote["status"]): string {
  return status === "open" ? "Abierta" : status === "converted" ? "Convertida" : "Cerrada";
}

function emailHref(value: string | null): string | undefined {
  const email = value?.trim() ?? "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${email}` : undefined;
}

function whatsAppHref(value: string | null): string | undefined {
  const phone = value ? normalizeCustomerPhone(value) : undefined;
  return phone ? `https://wa.me/${phone.slice(1)}` : undefined;
}

export function QuotePreview({ open, onClose, quote }: QuotePreviewProps) {
  const [pdfState, setPdfState] = useState<"idle" | "saving">("idle");
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [documentState, setDocumentState] = useState<"idle" | "saving">("idle");
  const [documentMessage, setDocumentMessage] = useState<string | null>(null);
  const [documentRefreshKey, setDocumentRefreshKey] = useState(0);
  const [referenceImages, setReferenceImages] = useState<readonly QuoteReferenceImageSelection[]>(
    [],
  );
  const mailto = emailHref(quote.contact_email_snapshot);
  const whatsApp = whatsAppHref(quote.contact_phone_snapshot);

  useEffect(() => {
    if (!open) return;
    const previousTitle = document.title;
    document.title = `Presupuesto ${quote.document_number} - Publiex`;
    return () => {
      document.title = previousTitle;
    };
  }, [open, quote.document_number]);

  useEffect(() => {
    if (!open) setReferenceImages([]);
  }, [open]);

  useEffect(() => {
    setReferenceImages([]);
  }, [quote.id]);

  function pdfOptions(): QuotePdfOptions {
    return {
      logoUrl,
      filename: `presupuesto-${quote.document_number}.pdf`,
      referenceImages: referenceImages.map(({ url, label, altText }) => ({ url, label, altText })),
    };
  }

  function savePdf() {
    if (pdfState === "saving") return;
    setPdfState("saving");
    setPdfError(null);
    void downloadQuotePdf(quote, pdfOptions())
      .then((result) => {
        if (!result) throw new Error("La descarga solo está disponible en el navegador.");
      })
      .catch((error: unknown) => {
        setPdfError(error instanceof Error ? error.message : "No se pudo guardar el PDF.");
      })
      .finally(() => setPdfState("idle"));
  }

  function saveDocumentPdf() {
    if (documentState === "saving") return;
    setDocumentState("saving");
    setDocumentMessage(null);
    void buildQuotePdf(quote, pdfOptions())
      .then((result) => uploadDocumentPdf("quote", quote.id, result.bytes, result.filename))
      .then(() => {
        setDocumentMessage("PDF guardado en documentos.");
        setDocumentRefreshKey((current) => current + 1);
      })
      .catch((error: unknown) => {
        setDocumentMessage(error instanceof Error ? error.message : "No se pudo guardar el PDF.");
      })
      .finally(() => setDocumentState("idle"));
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Vista previa del presupuesto"
      className="receipt-modal"
    >
      <div className="receipt-toolbar quote-preview__toolbar">
        <Button size="sm" onClick={savePdf} disabled={pdfState === "saving"}>
          <Download size={15} aria-hidden="true" />
          {pdfState === "saving" ? "Generando PDF…" : "Exportar PDF"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={saveDocumentPdf}
          disabled={documentState === "saving"}
        >
          <Download size={15} aria-hidden="true" />
          {documentState === "saving" ? "Guardando…" : "Guardar en documentos"}
        </Button>
        <Button size="sm" onClick={() => window.print()}>
          <Printer size={15} aria-hidden="true" />
          Imprimir / PDF
        </Button>
        {mailto ? (
          <a className="publiex-button publiex-button--secondary publiex-button--sm" href={mailto}>
            <Mail size={15} aria-hidden="true" />
            Enviar correo
          </a>
        ) : null}
        {whatsApp ? (
          <a
            className="publiex-button publiex-button--secondary publiex-button--sm"
            href={whatsApp}
            target="_blank"
            rel="noreferrer"
          >
            <MessageCircle size={15} aria-hidden="true" />
            Abrir WhatsApp
          </a>
        ) : null}
        <Button size="sm" variant="secondary" onClick={onClose}>
          <X size={15} aria-hidden="true" />
          Cerrar
        </Button>
      </div>
      {pdfError ? (
        <p className="receipt-toolbar__error" role="alert">
          {pdfError}
        </p>
      ) : null}
      {documentMessage ? (
        <p className="receipt-toolbar__status" role="status">
          {documentMessage}
        </p>
      ) : null}
      {!mailto && !whatsApp ? (
        <p className="quote-preview__contact-hint" role="status">
          Agrega teléfono o correo al cliente para habilitar el envío directo.
        </p>
      ) : null}
      <QuoteReferenceImages
        open={open}
        items={quote.items}
        selected={referenceImages}
        onSelectionChange={setReferenceImages}
      />
      <DocumentFilesPanel
        open={open}
        type="quote"
        documentId={quote.id}
        refreshKey={documentRefreshKey}
        allowDelete
      />
      <div className="receipt-sheet quote-sheet" id="quote-sheet">
        <header className="receipt-sheet__head">
          <div className="receipt-brand">
            <img className="receipt-brand__img" src={logoUrl} alt="Publiex Maracaibo" />
            <div>
              <strong className="receipt-brand__name">PUBLIEX</strong>
              <span className="receipt-brand__sub">MARACAIBO</span>
            </div>
          </div>
          <div className="receipt-sheet__doc">
            <strong>Presupuesto</strong>
            <span>{quote.document_number}</span>
          </div>
        </header>

        <section className="receipt-sheet__meta" aria-label="Datos del presupuesto">
          <div>
            <span>Cliente</span>
            <strong>{quote.customer_name_snapshot}</strong>
          </div>
          <div>
            <span>Válida hasta</span>
            <strong>{quote.expires_at ?? "Sin vencimiento"}</strong>
          </div>
          <div>
            <span>Fecha</span>
            <strong>{quote.business_date}</strong>
          </div>
          <div>
            <span>Estado</span>
            <strong>{statusLabel(quote.status)}</strong>
          </div>
        </section>

        {quote.address_snapshot ? (
          <p className="receipt-sheet__address">
            <strong>Dirección:</strong> {quote.address_snapshot}
          </p>
        ) : null}

        <div className="receipt-sheet__table-wrap">
          <table className="receipt-sheet__table">
            <caption className="sr-only">Productos del presupuesto</caption>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Categoría</th>
                <th className="receipt-sheet__num">Cantidad</th>
                <th className="receipt-sheet__num">Precio</th>
                <th className="receipt-sheet__num">Descuento</th>
                <th className="receipt-sheet__num">Total</th>
              </tr>
            </thead>
            <tbody>
              {quote.items.map((item) => (
                <tr key={item.id}>
                  <td data-label="Producto">
                    <strong>{item.product_name_snapshot}</strong>
                    {item.variant_name_snapshot ? <span>{item.variant_name_snapshot}</span> : null}
                    {item.description_snapshot ? <span>{item.description_snapshot}</span> : null}
                  </td>
                  <td data-label="Categoría">{item.category_name_snapshot}</td>
                  <td className="receipt-sheet__num" data-label="Cantidad">
                    {item.quantity}
                  </td>
                  <td className="receipt-sheet__num" data-label="Precio">
                    {formatPriceMinor(item.applied_unit_price_minor)}
                  </td>
                  <td className="receipt-sheet__num" data-label="Descuento">
                    {formatMinor(
                      item.quantity_discount_total_minor +
                        item.manual_line_discount_total_minor +
                        item.allocated_general_discount_minor,
                      { zeroLabel: "money" },
                    )}
                  </td>
                  <td className="receipt-sheet__num" data-label="Total">
                    <strong>{formatMinor(item.line_total_minor, { zeroLabel: "money" })}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="receipt-sheet__totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{formatMinor(quote.items_subtotal_minor, { zeroLabel: "money" })}</dd>
          </div>
          {quote.general_discount_minor > 0 ? (
            <div>
              <dt>Descuento</dt>
              <dd>{formatMinor(quote.general_discount_minor, { zeroLabel: "money" })}</dd>
            </div>
          ) : null}
          {quote.tax_enabled && quote.tax_minor > 0 ? (
            <div>
              <dt>IVA</dt>
              <dd>{formatMinor(quote.tax_minor, { zeroLabel: "money" })}</dd>
            </div>
          ) : null}
          <div className="receipt-sheet__totals--total">
            <dt>Total</dt>
            <dd>{formatMinor(quote.total_minor, { zeroLabel: "money" })}</dd>
          </div>
        </dl>

        {quote.payment_terms_snapshot ||
        quote.delivery_terms_snapshot ||
        quote.conditions_snapshot ||
        quote.notes ? (
          <section className="quote-sheet__details" aria-label="Condiciones del presupuesto">
            {quote.payment_terms_snapshot ? (
              <p>
                <strong>Forma de pago:</strong> {quote.payment_terms_snapshot}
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
          </section>
        ) : null}

        <footer className="receipt-sheet__foot">
          <span>Gracias por su preferencia</span>
          <span>Publiex Maracaibo</span>
        </footer>
      </div>
    </Modal>
  );
}
