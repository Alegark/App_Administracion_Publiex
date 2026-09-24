import { Button, Modal } from "@publiex/ui";

import { formatOrderMoney } from "./orders-data";
import "./orders.css";

export interface OrderDeliverBalanceDialogProps {
  readonly open: boolean;
  readonly orderLabel: string;
  readonly balanceMinor: number;
  readonly saving?: boolean;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * Warns before marking an order delivered while balance remains unpaid.
 * SPECS §14: warn and allow the admin to continue; never block.
 */
export function OrderDeliverBalanceDialog({
  open,
  orderLabel,
  balanceMinor,
  saving = false,
  onConfirm,
  onCancel,
}: OrderDeliverBalanceDialogProps) {
  return (
    <Modal
      open={open}
      onClose={saving ? () => undefined : onCancel}
      title="Entrega con saldo pendiente"
      className="order-deliver-balance-modal"
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={saving}>
            Cancelar
          </Button>
          <Button onClick={onConfirm} disabled={saving}>
            {saving ? "Guardando…" : "Entregar de todos modos"}
          </Button>
        </>
      }
    >
      <div className="order-deliver-balance">
        <p className="order-deliver-balance__question">
          El pedido {orderLabel} aún tiene saldo pendiente.
        </p>
        <p>
          Saldo: <strong>{formatOrderMoney(balanceMinor)}</strong>. Puedes marcar Entregado y
          continuar cobrando después.
        </p>
      </div>
    </Modal>
  );
}
