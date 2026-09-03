import { Button, Modal } from "@publiex/ui";

import "./orders.css";

export interface OrderDoneReminderDialogProps {
  readonly open: boolean;
  readonly orderLabel: string;
  readonly saving?: boolean;
  readonly onSendNow: () => void;
  readonly onNowNo: () => void;
  readonly onCancel: () => void;
}

/**
 * Confirms the operator's choice before a pending order becomes done.
 *
 * The real email provider is intentionally not called here. Keeping the
 * unavailable action visible makes the delivery boundary explicit while
 * `Ahora no` still performs the existing status transition.
 */
export function OrderDoneReminderDialog({
  open,
  orderLabel,
  saving = false,
  onSendNow,
  onNowNo,
  onCancel,
}: OrderDoneReminderDialogProps) {
  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onCancel}
      title="Aviso al marcar pedido como hecho"
      className="order-done-reminder-modal"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button variant="secondary" onClick={onNowNo} disabled={saving}>
            {saving ? "Guardando…" : "Ahora no"}
          </Button>
          <Button
            onClick={onSendNow}
            disabled
            aria-describedby="order-done-reminder-delivery-status"
            title="El envío transaccional todavía no está habilitado"
          >
            Enviar ahora
          </Button>
        </>
      }
    >
      <div className="order-done-reminder">
        <p className="order-done-reminder__question">¿Enviar aviso por correo ahora?</p>
        <p>Pedido {orderLabel} quedará marcado como hecho al confirmar “Ahora no”.</p>
        <p id="order-done-reminder-delivery-status" className="order-done-reminder__hint">
          El envío de correo aún no está habilitado. No se realizará ninguna llamada al proveedor.
        </p>
      </div>
    </Modal>
  );
}
