import { useState } from "react";

import { Badge, Button } from "@publiex/ui";
import { Plus } from "lucide-react";

import { payments } from "./payments-data";
import { RegisterPaymentModal } from "./RegisterPaymentModal";
import { MoneyText } from "../../app/currency";
import "./payments.css";

export function PaymentsPage() {
  const [paymentsState, setPaymentsState] = useState(payments);
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Pagos</h1>
          <p>4 registrados hoy · $485 recibidos</p>
        </div>
        <div className="page__actions">
          <Button onClick={() => setModalOpen(true)}>
            <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
            Registrar pago
          </Button>
        </div>
      </header>

      <section className="page__panel" aria-label="Lista de pagos">
        <div className="data-list__head payments-list__row" aria-hidden="true">
          <span>Pago</span>
          <span>Pedido</span>
          <span>Cliente</span>
          <span>Monto</span>
          <span>Método</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {paymentsState.map((payment) => (
            <li key={payment.id} className="data-list__row payments-list__row">
              <div className="data-row__main">
                <strong>{payment.id}</strong>
                <span className="data-row__hint">{payment.date}</span>
              </div>
              <div className="data-row__cell" data-label="Pedido">
                <Badge tone="neutral">{payment.order}</Badge>
              </div>
              <div className="data-row__main">
                <strong>{payment.customer}</strong>
              </div>
              <div className="data-row__cell" data-label="Monto">
                <strong>
                  <MoneyText value={payment.amount} />
                </strong>
              </div>
              <div className="data-row__cell" data-label="Método">
                {payment.method}
              </div>
              <div className="data-row__actions">
                <Button size="sm" variant="secondary">
                  Ver
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <RegisterPaymentModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onRegister={(payment) => {
          setPaymentsState((current) => [
            {
              id: payment.id,
              order: payment.order,
              customer: payment.customer,
              amount: `$${payment.amount.toFixed(2)}`,
              method: payment.method,
              date: "hoy",
            },
            ...current,
          ]);
        }}
      />
    </div>
  );
}
