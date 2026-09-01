import { useEffect, useState } from "react";

import type { Receipt } from "@publiex/api-contract";
import { Button, Modal } from "@publiex/ui";
import { Download, Printer, X } from "lucide-react";

import { formatOrderMoney, formatOrderPrice, orderStatusLabel } from "./orders-data";
import { buildReceiptPdf, downloadReceiptPdf } from "./receipt-pdf";
import { uploadDocumentPdf } from "../documents/document-files-api";
import { DocumentFilesPanel } from "../documents/DocumentFilesPanel";
import logoUrl from "../../assets/logo-publiex.png";
import "./receipt-preview.css";

interface ReceiptPreviewProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly receipt: Receipt;
}

export function ReceiptPreview({ open, onClose, receipt }: ReceiptPreviewProps) {
  const [pdfState, setPdfState] = useState<"idle" | "saving">("idle");
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [documentState, setDocumentState] = useState<"idle" | "saving">("idle");
  const [documentMessage, setDocumentMessage] = useState<string | null>(null);
  const [documentRefreshKey, setDocumentRefreshKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    const previousTitle = document.title;
    document.title = `Recibo ${receipt.document_number} - Publiex`;
    return () => {
      document.title = previousTitle;
    };
  }, [open, receipt.document_number]);

  function savePdf() {
    if (pdfState === "saving") return;
    setPdfState("saving");
    setPdfError(null);
    void downloadReceiptPdf(receipt, {
      logoUrl,
      filename: `recibo-${receipt.document_number}.pdf`,
    })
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
    void buildReceiptPdf(receipt, {
      logoUrl,
      filename: `recibo-${receipt.document_number}.pdf`,
    })
      .then((result) => uploadDocumentPdf("receipt", receipt.id, result.bytes, result.filename))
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
    <Modal open={open} onClose={onClose} title="Recibo" className="receipt-modal">
      <div className="receipt-toolbar">
        <Button size="sm" onClick={savePdf} disabled={pdfState === "saving"}>
          <Download size={15} aria-hidden="true" />
          {pdfState === "saving" ? "Generando PDF…" : "Guardar PDF"}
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
      <DocumentFilesPanel
        open={open}
        type="receipt"
        documentId={receipt.id}
        refreshKey={documentRefreshKey}
        allowDelete
      />
      <div className="receipt-sheet" id="receipt-sheet">
        <header className="receipt-sheet__head">
          <div className="receipt-brand">
            <img className="receipt-brand__img" src={logoUrl} alt="Publiex Maracaibo" />
            <div>
              <strong className="receipt-brand__name">PUBLIEX</strong>
              <span className="receipt-brand__sub">MARACAIBO</span>
            </div>
          </div>
          <div className="receipt-sheet__doc">
            <strong>Recibo</strong>
            <span>{receipt.document_number}</span>
          </div>
        </header>

        <section className="receipt-sheet__meta" aria-label="Datos del recibo">
          <div>
            <span>Cliente</span>
            <strong>{receipt.customer_name_snapshot}</strong>
          </div>
          <div>
            <span>Pedido</span>
            <strong>{receipt.order_document_number}</strong>
          </div>
          <div>
            <span>Fecha</span>
            <strong>{receipt.business_date}</strong>
          </div>
          <div>
            <span>Estado</span>
            <strong>{orderStatusLabel[receipt.order_status]}</strong>
          </div>
        </section>

        {receipt.address_snapshot ? (
          <p className="receipt-sheet__address">
            <strong>Dirección:</strong> {receipt.address_snapshot}
          </p>
        ) : null}

        <div className="receipt-sheet__table-wrap">
          <table className="receipt-sheet__table">
            <caption className="sr-only">Productos del recibo</caption>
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
              {receipt.items.map((item) => (
                <tr key={item.id}>
                  <td data-label="Producto">
                    <strong>{item.product_name_snapshot}</strong>
                    {item.variant_name_snapshot ? <span>{item.variant_name_snapshot}</span> : null}
                  </td>
                  <td data-label="Categoría">{item.category_name_snapshot}</td>
                  <td className="receipt-sheet__num" data-label="Cantidad">
                    {item.quantity}
                  </td>
                  <td className="receipt-sheet__num" data-label="Precio">
                    {formatOrderPrice(item.unit_price_minor)}
                  </td>
                  <td className="receipt-sheet__num" data-label="Descuento">
                    {formatOrderMoney(item.discount_minor)}
                  </td>
                  <td className="receipt-sheet__num" data-label="Total">
                    <strong>{formatOrderMoney(item.line_total_minor)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <dl className="receipt-sheet__totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{formatOrderMoney(receipt.items_subtotal_minor)}</dd>
          </div>
          {receipt.general_discount_minor > 0 ? (
            <div>
              <dt>Descuento</dt>
              <dd>{formatOrderMoney(receipt.general_discount_minor)}</dd>
            </div>
          ) : null}
          {receipt.tax_enabled && receipt.tax_minor > 0 ? (
            <div>
              <dt>IVA</dt>
              <dd>{formatOrderMoney(receipt.tax_minor)}</dd>
            </div>
          ) : null}
          <div className="receipt-sheet__totals--total">
            <dt>Total</dt>
            <dd>{formatOrderMoney(receipt.total_minor)}</dd>
          </div>
          <div>
            <dt>Pagado</dt>
            <dd>{formatOrderMoney(receipt.paid_minor)}</dd>
          </div>
          <div className="receipt-sheet__totals--balance">
            <dt>Pendiente</dt>
            <dd>{formatOrderMoney(receipt.balance_minor)}</dd>
          </div>
        </dl>

        <footer className="receipt-sheet__foot">
          <span>Gracias por su compra</span>
          <span>Publiex Maracaibo</span>
        </footer>
      </div>
    </Modal>
  );
}
