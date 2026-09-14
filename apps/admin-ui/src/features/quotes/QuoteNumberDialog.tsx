import { useEffect } from "react";

import { Button, Input, Modal, Textarea } from "@publiex/ui";
import type { QuoteStatus } from "@publiex/api-contract";
import "./quote-detail.css";

export interface QuoteNumberDialogProps {
  readonly open: boolean;
  readonly quote: { readonly document_number: string; readonly status: QuoteStatus };
  readonly newNumber: string;
  readonly reason: string;
  readonly saving: boolean;
  readonly error?: string | null;
  readonly onNewNumberChange: (value: string) => void;
  readonly onReasonChange: (value: string) => void;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}

export function QuoteNumberDialog({
  open,
  quote,
  newNumber,
  reason,
  saving,
  error,
  onNewNumberChange,
  onReasonChange,
  onClose,
  onConfirm,
}: QuoteNumberDialogProps) {
  useEffect(() => {
    if (open) document.getElementById("quote-number-new")?.focus();
  }, [open]);

  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onClose}
      title="Cambiar número"
      footer={
        <div className="quote-detail__close-actions">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={onConfirm} disabled={saving}>
            {saving ? "Guardando…" : "Confirmar cambio"}
          </Button>
        </div>
      }
    >
      <p>
        El número interno y las relaciones de esta cotización se conservan. El servidor aplicará el
        prefijo y el relleno configurados.
      </p>
      <Input
        id="quote-number-new"
        label="Nuevo número"
        type="number"
        min="1"
        step="1"
        inputMode="numeric"
        value={newNumber}
        onChange={(event) => onNewNumberChange(event.target.value)}
      />
      <Textarea
        id="quote-number-reason"
        label="Razón obligatoria"
        rows={3}
        value={reason}
        onChange={(event) => onReasonChange(event.target.value)}
        placeholder="Ej. Continuidad con el número externo del cliente"
      />
      <p className="quote-detail__number-confirmation" role="status">
        Confirmar cambio: {quote.document_number} → {newNumber || "—"}
      </p>
      {quote.status === "converted" ? (
        <p className="quote-detail__number-warning">
          Esta cotización ya está convertida. El número de pedido no cambia.
        </p>
      ) : null}
      <p className="quote-detail__number-warning">
        Un PDF o mensaje anterior conserva el número previo; los documentos futuros usarán el nuevo.
      </p>
      {error ? (
        <p className="quote-detail__form-error" role="alert">
          {error}
        </p>
      ) : null}
    </Modal>
  );
}
