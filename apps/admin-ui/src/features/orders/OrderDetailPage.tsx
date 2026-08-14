import { useState } from "react";

import { Badge, Button, useToast } from "@publiex/ui";
import { ArrowLeft, CheckCircle2, FileText, MessageCircle, PlusCircle } from "lucide-react";

import { MoneyText } from "../../app/currency";
import { RegisterPaymentModal } from "../payments/RegisterPaymentModal";
import { ReceiptPreview } from "./ReceiptPreview";
import { orderStatusLabel, orderStatusTone } from "./orders-data";
import type { OrderRow, OrderStatus } from "./orders-data";
import "./order-detail.css";

interface OrderDetailPageProps {
  order: OrderRow;
  onBack: () => void;
  onNavigate: (module: string) => void;
}

export function OrderDetailPage({ order, onBack, onNavigate }: OrderDetailPageProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState<OrderStatus>(order.status);
  const [paid, setPaid] = useState(order.paid);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);

  const total = order.lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const paidAmount = Number.parseFloat(paid.replace(/[^0-9.-]/g, "")) || 0;
  const balance = Math.max(0, total - paidAmount);

  const markDone = () => {
    setStatus("hecho");
    toast("Pedido marcado como hecho.", "success");
  };

  return (
    <div className="page order-detail">
      <div className="order-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" />
          Volver
        </Button>
        <div className="order-detail__badges">
          <Badge tone={orderStatusTone[status]}>{orderStatusLabel[status]}</Badge>
          {order.cut && status === "pendiente" ? (
            <Badge tone="warning">Corte solicitado</Badge>
          ) : null}
        </div>
      </div>

      <header className="page__header">
        <div className="page__heading">
          <h1>{order.id}</h1>
          <p>
            {order.created} · {order.customer}
          </p>
        </div>
        <div className="page__actions order-detail__actions">
          <Button
            variant="secondary"
            className="order-detail__whatsapp"
            onClick={() => onNavigate("Clientes")}
          >
            <MessageCircle size={15} aria-hidden="true" />
            WhatsApp
          </Button>
          <Button variant="secondary" onClick={() => setReceiptOpen(true)}>
            <FileText size={15} aria-hidden="true" />
            Recibo
          </Button>
        </div>
      </header>

      <div className="order-detail__grid">
        <section className="page__panel order-detail__section" aria-label="Productos">
          <div className="page__panel-head">
            <h2>Productos</h2>
            <Badge tone="neutral">
              {order.items} {order.items === 1 ? "producto" : "productos"}
            </Badge>
          </div>
          <div className="order-detail__table-wrap">
            <table className="order-detail__table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th className="order-detail__table-num">Cantidad</th>
                  <th className="order-detail__table-num">Total</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((line) => (
                  <tr key={line.name}>
                    <td>
                      <strong>{line.name}</strong>
                      <span>{line.category}</span>
                    </td>
                    <td className="order-detail__table-num">{line.quantity}</td>
                    <td className="order-detail__table-num">
                      <MoneyText value={line.unitPrice * line.quantity} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="order-detail__aside" aria-label="Pagos y acciones">
          <section className="page__panel order-detail__summary">
            <h2>Resumen</h2>
            <dl className="order-detail__list">
              <div>
                <dt>Total</dt>
                <dd>
                  <MoneyText value={total} />
                </dd>
              </div>
              <div>
                <dt>Pagado</dt>
                <dd>
                  <MoneyText value={paid} />
                </dd>
              </div>
              <div>
                <dt>Pendiente</dt>
                <dd>
                  <MoneyText value={balance} />
                </dd>
              </div>
            </dl>
            <div className="order-detail__summary-actions">
              {status === "pendiente" ? (
                <>
                  <Button onClick={markDone}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    Marcar hecho
                  </Button>
                  {balance > 0 ? (
                    <Button variant="secondary" onClick={() => setPaymentOpen(true)}>
                      <PlusCircle size={15} aria-hidden="true" />
                      Registrar pago
                    </Button>
                  ) : null}
                </>
              ) : null}
              <Button variant="secondary" onClick={() => onNavigate("Clientes")}>
                Ver cliente
              </Button>
              <Button variant="secondary" onClick={() => setReceiptOpen(true)}>
                <FileText size={15} aria-hidden="true" />
                Recibo
              </Button>
            </div>
          </section>
        </aside>
      </div>

      <RegisterPaymentModal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        presetOrderId={order.id}
        onRegister={(payment) => {
          setPaid((current) => {
            const currentPaid = Number.parseFloat(current.replace(/[^0-9.-]/g, "")) || 0;
            return `$${(currentPaid + payment.amount).toFixed(2)}`;
          });
          setPaymentOpen(false);
        }}
      />

      <ReceiptPreview
        open={receiptOpen}
        onClose={() => setReceiptOpen(false)}
        order={order}
        statusLabel={orderStatusLabel[status]}
        paid={paid}
        balance={balance}
      />
    </div>
  );
}
