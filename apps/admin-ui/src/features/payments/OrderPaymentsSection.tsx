import type { OrderBalanceSnapshot, Payment, PaymentMethod } from "@publiex/api-contract";
import { Badge, Button } from "@publiex/ui";
import { CreditCard, RefreshCw } from "lucide-react";

import { formatPaymentAmount, formatPaymentDate, formatPaymentMinor } from "./payments-format";
import "./order-payments.css";

export interface OrderPaymentsState {
  readonly loading: boolean;
  readonly error: string | null;
  readonly payments: readonly Payment[];
  readonly methods: readonly PaymentMethod[];
  readonly balance: OrderBalanceSnapshot | null;
}

function formatUsdMinor(value: number): string {
  return formatPaymentMinor(value);
}

interface OrderPaymentsSectionProps {
  readonly state: OrderPaymentsState;
  readonly orderBalanceMinor: number;
  readonly orderPaidMinor: number;
  readonly onRetry: () => void;
  readonly onRegister: () => void;
}

export function OrderPaymentsSection({
  state,
  orderBalanceMinor,
  orderPaidMinor,
  onRetry,
  onRegister,
}: OrderPaymentsSectionProps) {
  const balanceMinor = state.balance?.balance_minor ?? orderBalanceMinor;
  const paidMinor = state.balance?.paid_minor ?? orderPaidMinor;
  const canRegister =
    !state.loading && !state.error && state.methods.length > 0 && balanceMinor > 0;

  return (
    <section className="page__panel order-payments" aria-label="Pagos del pedido">
      <div className="page__panel-head order-payments__head">
        <div>
          <h2>Pagos del pedido</h2>
          <p className="order-payments__subtitle">
            {state.payments.length === 1
              ? "1 pago registrado"
              : `${state.payments.length} pagos registrados`}
          </p>
        </div>
        <div className="order-payments__header-actions">
          <Badge tone="neutral">Saldo {formatUsdMinor(balanceMinor)}</Badge>
          <Button
            size="sm"
            variant="secondary"
            onClick={onRegister}
            disabled={!canRegister}
            title={
              state.loading
                ? "Cargando métodos de pago"
                : state.error
                  ? "Reintenta la carga de pagos"
                  : state.methods.length === 0
                    ? "No hay métodos activos"
                    : balanceMinor <= 0
                      ? "El pedido ya está pagado"
                      : undefined
            }
          >
            <CreditCard size={15} aria-hidden="true" /> Registrar pago
          </Button>
        </div>
      </div>

      <div className="order-payments__summary" aria-label="Resumen de pagos">
        <div>
          <span>Pagado</span>
          <strong>{formatUsdMinor(paidMinor)}</strong>
        </div>
        <div>
          <span>Saldo pendiente</span>
          <strong className={balanceMinor > 0 ? "order-payments__balance" : undefined}>
            {formatUsdMinor(balanceMinor)}
          </strong>
        </div>
      </div>

      {state.error ? (
        <div className="order-payments__state" role="alert">
          <p>{state.error}</p>
          <Button size="sm" variant="secondary" onClick={onRetry}>
            <RefreshCw size={15} aria-hidden="true" /> Reintentar
          </Button>
        </div>
      ) : state.loading ? (
        <p className="order-payments__state" role="status" aria-live="polite">
          Cargando pagos…
        </p>
      ) : (
        <>
          {state.methods.length === 0 ? (
            <p className="order-payments__notice" role="note">
              No hay métodos de pago activos configurados. Puedes consultar los pagos existentes,
              pero no registrar uno nuevo.
            </p>
          ) : null}

          {state.payments.length === 0 ? (
            <div className="order-payments__empty">
              <p>Aún no hay pagos registrados para este pedido.</p>
              {balanceMinor > 0 && state.methods.length > 0 ? (
                <Button size="sm" variant="secondary" onClick={onRegister}>
                  Registrar el primer pago
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="order-payments__table-head" aria-hidden="true">
                <span>Fecha</span>
                <span>Método</span>
                <span>Monto</span>
                <span>Referencia</span>
              </div>
              <ul className="order-payments__list">
                {state.payments.map((payment) => (
                  <li className="order-payments__row" key={payment.id}>
                    <div className="order-payments__cell" data-label="Fecha">
                      <span>{formatPaymentDate(payment.received_at)}</span>
                    </div>
                    <div className="order-payments__cell" data-label="Método">
                      <span>{payment.method_label_snapshot}</span>
                    </div>
                    <div className="order-payments__cell order-payments__amount" data-label="Monto">
                      <strong>{formatPaymentAmount(payment)}</strong>
                    </div>
                    <div className="order-payments__cell" data-label="Referencia">
                      <span>{payment.reference ?? "Sin referencia"}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
