import { useCallback, useEffect, useRef, useState } from "react";

import { Badge, Button, useToast } from "@publiex/ui";
import {
  ArrowLeft,
  CheckCircle2,
  FileText,
  Pencil,
  RefreshCw,
  Scissors,
  Trash2,
} from "lucide-react";
import type {
  CreatePaymentRequest,
  Order,
  OrderBalanceSnapshot,
  OrderStatus,
  Payment,
  Receipt,
} from "@publiex/api-contract";

import { mutationErrorMessage } from "../../app/mutation-guard";
import {
  createOrderReceipt,
  deleteOrder,
  getOrder,
  OrderMutationError,
  setOrderCutRequested,
  setOrderStatus,
} from "./orders-api";
import {
  createPayment,
  getOrderPaymentBalance,
  listPaymentMethods,
  listPaymentsByOrder,
} from "../payments/payments-api";
import { OrderPaymentModal } from "../payments/OrderPaymentModal";
import { OrderPaymentsSection, type OrderPaymentsState } from "../payments/OrderPaymentsSection";
import { ReceiptPreview } from "./ReceiptPreview";
import { OrderDeliverBalanceDialog } from "./OrderDeliverBalanceDialog";
import { OrderDoneReminderDialog } from "./OrderDoneReminderDialog";
import {
  formatOrderMoney,
  formatOrderPrice,
  orderStatusLabel,
  orderStatusTone,
} from "./orders-data";
import "./order-detail.css";

interface OrderDetailContentProps {
  readonly order: Order;
  readonly onBack: () => void;
  readonly onEdit: () => void;
  readonly onStatus: (status: OrderStatus) => void;
  readonly onCut: () => void;
  readonly saving: boolean;
  readonly paymentState?: OrderPaymentsState;
  readonly onPaymentRetry?: () => void;
  readonly onOpenPayment?: () => void;
  readonly onReceipt?: () => void;
  readonly onDelete?: () => void;
  readonly receiptLoading?: boolean;
}

export function OrderDetailContent({
  order,
  onBack,
  onEdit,
  onStatus,
  onCut,
  saving,
  paymentState,
  onPaymentRetry,
  onOpenPayment,
  onReceipt,
  onDelete,
  receiptLoading = false,
}: OrderDetailContentProps) {
  const paymentBalanceMinor = paymentState?.balance?.balance_minor ?? order.balance_minor;
  const paymentPaidMinor = paymentState?.balance?.paid_minor ?? order.paid_minor;

  return (
    <div className="page order-detail">
      <div className="order-detail__top">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" /> Volver
        </Button>
        <div className="order-detail__badges">
          <Badge tone={orderStatusTone[order.status]}>{orderStatusLabel[order.status]}</Badge>
          {order.cut_requested ? <Badge tone="warning">Corte solicitado</Badge> : null}
        </div>
      </div>

      <header className="page__header">
        <div className="page__heading">
          <h1>{order.document_number}</h1>
          <p>
            {order.business_date} · {order.customer_name_snapshot ?? "Sin cliente asignado"}
          </p>
        </div>
        <div className="page__actions order-detail__actions">
          <Button variant="secondary" onClick={onEdit} disabled={saving}>
            <Pencil size={15} aria-hidden="true" /> Editar
          </Button>
        </div>
      </header>

      <div className="order-detail__grid">
        <div className="order-detail__main">
          <section className="page__panel order-detail__section" aria-label="Productos">
            <div className="page__panel-head">
              <h2>Productos</h2>
              <Badge tone="neutral">
                {order.items.length} {order.items.length === 1 ? "línea" : "líneas"}
              </Badge>
            </div>
            <div className="order-detail__table-wrap">
              <table className="order-detail__table">
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th className="order-detail__table-num">Cantidad</th>
                    <th className="order-detail__table-num">Precio</th>
                    <th className="order-detail__table-num">Descuento</th>
                    <th className="order-detail__table-num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item) => {
                    const discount =
                      item.quantity_discount_total_minor +
                      item.manual_line_discount_total_minor +
                      item.allocated_general_discount_minor;
                    return (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.product_name_snapshot}</strong>
                          <span>
                            {item.category_name_snapshot}
                            {item.variant_name_snapshot ? ` · ${item.variant_name_snapshot}` : ""}
                          </span>
                        </td>
                        <td className="order-detail__table-num" data-label="Cantidad">
                          {item.quantity}
                        </td>
                        <td className="order-detail__table-num" data-label="Precio">
                          {formatOrderPrice(item.applied_unit_price_minor)}
                        </td>
                        <td className="order-detail__table-num" data-label="Descuento">
                          {formatOrderMoney(discount)}
                        </td>
                        <td className="order-detail__table-num" data-label="Total">
                          <strong>{formatOrderMoney(item.line_total_minor)}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {paymentState && onPaymentRetry && onOpenPayment ? (
            <OrderPaymentsSection
              state={paymentState}
              orderBalanceMinor={order.balance_minor}
              orderPaidMinor={order.paid_minor}
              onRetry={onPaymentRetry}
              onRegister={onOpenPayment}
            />
          ) : null}
        </div>

        <aside className="order-detail__aside" aria-label="Resumen y cliente">
          <section className="page__panel order-detail__summary">
            <h2>Resumen</h2>
            <dl className="order-detail__list">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatOrderMoney(order.items_subtotal_minor)}</dd>
              </div>
              <div>
                <dt>Descuento general</dt>
                <dd>{formatOrderMoney(order.general_discount_minor)}</dd>
              </div>
              <div>
                <dt>IVA</dt>
                <dd>{formatOrderMoney(order.tax_minor)}</dd>
              </div>
              <div className="order-detail__grand-total">
                <dt>Total</dt>
                <dd>{formatOrderMoney(order.total_minor)}</dd>
              </div>
              <div>
                <dt>Pagado</dt>
                <dd>{formatOrderMoney(paymentPaidMinor)}</dd>
              </div>
              <div>
                <dt>Saldo</dt>
                <dd>{formatOrderMoney(paymentBalanceMinor)}</dd>
              </div>
            </dl>
            <div className="order-detail__summary-actions">
              {order.status === "pending" ? (
                <Button onClick={() => onStatus("done")} disabled={saving}>
                  <CheckCircle2 size={15} aria-hidden="true" /> Marcar hecho
                </Button>
              ) : order.status === "done" ? (
                <Button onClick={() => onStatus("delivered")} disabled={saving}>
                  <CheckCircle2 size={15} aria-hidden="true" /> Marcar entregado
                </Button>
              ) : null}
              {order.status === "pending" ? (
                <Button variant="secondary" onClick={onCut} disabled={saving}>
                  <Scissors size={15} aria-hidden="true" />
                  {order.cut_requested ? "Quitar corte solicitado" : "Solicitar corte"}
                </Button>
              ) : null}
              {onReceipt ? (
                <Button variant="secondary" onClick={onReceipt} disabled={saving || receiptLoading}>
                  <FileText size={15} aria-hidden="true" />
                  {receiptLoading ? "Preparando recibo…" : "Recibo"}
                </Button>
              ) : null}
              <label className="order-detail__status-control">
                <span>Cambiar estado</span>
                <select
                  value={order.status}
                  aria-label={`Cambiar estado de ${order.document_number}`}
                  disabled={saving}
                  onChange={(event) => onStatus(event.target.value as OrderStatus)}
                >
                  <option value="pending">Pendiente</option>
                  <option value="done">Hecho</option>
                  <option value="delivered">Entregado</option>
                </select>
              </label>
              {onDelete ? (
                <Button variant="danger" onClick={onDelete} disabled={saving}>
                  <Trash2 size={15} aria-hidden="true" /> Eliminar pedido
                </Button>
              ) : null}
            </div>
          </section>
          <section className="page__panel order-detail__summary">
            <h2>Cliente y condiciones</h2>
            <dl className="order-detail__list">
              <div>
                <dt>Nombre</dt>
                <dd>{order.customer_name_snapshot ?? "Sin cliente asignado"}</dd>
              </div>
              {order.contact_phone_snapshot ? (
                <div>
                  <dt>Teléfono</dt>
                  <dd>{order.contact_phone_snapshot}</dd>
                </div>
              ) : null}
              {order.contact_email_snapshot ? (
                <div>
                  <dt>Email</dt>
                  <dd>{order.contact_email_snapshot}</dd>
                </div>
              ) : null}
            </dl>
            {order.payment_terms_snapshot ||
            order.delivery_terms_snapshot ||
            order.conditions_snapshot ||
            order.notes ? (
              <div className="order-detail__notes">
                {order.payment_terms_snapshot ? (
                  <p>
                    <strong>Pago:</strong> {order.payment_terms_snapshot}
                  </p>
                ) : null}
                {order.delivery_terms_snapshot ? (
                  <p>
                    <strong>Entrega:</strong> {order.delivery_terms_snapshot}
                  </p>
                ) : null}
                {order.conditions_snapshot ? (
                  <p>
                    <strong>Condiciones:</strong> {order.conditions_snapshot}
                  </p>
                ) : null}
                {order.notes ? (
                  <p>
                    <strong>Notas:</strong> {order.notes}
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

interface OrderDetailPageProps {
  readonly orderId: string;
  readonly onBack: () => void;
  readonly onEdit: () => void;
  readonly onChanged: () => void;
}

const EMPTY_PAYMENT_STATE: OrderPaymentsState = {
  loading: true,
  error: null,
  payments: [],
  methods: [],
  balance: null,
};

function paymentLoadError(value: unknown): string {
  return value instanceof Error && value.message
    ? value.message
    : "No se pudieron cargar los pagos del pedido.";
}

export function OrderDetailPage({ orderId, onBack, onEdit, onChanged }: OrderDetailPageProps) {
  const { toast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [paymentState, setPaymentState] = useState<OrderPaymentsState>(EMPTY_PAYMENT_STATE);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptLoading, setReceiptLoading] = useState(false);
  const [doneReminderOpen, setDoneReminderOpen] = useState(false);
  const [deliverBalanceOpen, setDeliverBalanceOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const loadSequence = useRef(0);
  const paymentLoadSequence = useRef(0);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    if (!mounted.current) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getOrder(orderId);
      if (mounted.current && requestId === loadSequence.current) setOrder(result);
    } catch {
      if (mounted.current && requestId === loadSequence.current)
        setError("No se pudo cargar el pedido.");
    } finally {
      if (mounted.current && requestId === loadSequence.current) setLoading(false);
    }
  }, [orderId]);

  const loadPayments = useCallback(async () => {
    const requestId = ++paymentLoadSequence.current;
    if (!mounted.current) return;
    setPaymentState((current) => ({ ...current, loading: true, error: null }));
    try {
      const [methods, payments, balance] = await Promise.all([
        listPaymentMethods(),
        listPaymentsByOrder(orderId),
        getOrderPaymentBalance(orderId),
      ]);
      if (mounted.current && requestId === paymentLoadSequence.current) {
        setPaymentState({ loading: false, error: null, methods, payments, balance });
      }
    } catch (value) {
      if (mounted.current && requestId === paymentLoadSequence.current) {
        setPaymentState((current) => ({
          ...current,
          loading: false,
          error: paymentLoadError(value),
        }));
      }
    }
  }, [orderId]);

  useEffect(() => {
    mounted.current = true;
    void load();
    void loadPayments();
    return () => {
      mounted.current = false;
      loadSequence.current += 1;
      paymentLoadSequence.current += 1;
    };
  }, [load, loadPayments]);

  const mutate = async (action: () => Promise<Order>, message: string): Promise<boolean> => {
    if (!order) return false;
    setSaving(true);
    try {
      setOrder(await action());
      setReceipt(null);
      setReceiptModalOpen(false);
      toast(message, "success");
      onChanged();
      return true;
    } catch (value) {
      toast(
        value instanceof OrderMutationError && value.code === "REVISION_CONFLICT"
          ? "El pedido cambió. Recarga la versión vigente e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo actualizar el pedido."),
        "warning",
      );
      await load();
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handlePaymentSubmit = async (input: CreatePaymentRequest): Promise<Payment> => {
    const payment = await createPayment(input);
    setReceipt(null);
    setPaymentModalOpen(false);
    await Promise.all([load(), loadPayments()]);
    onChanged();
    return payment;
  };

  const handleReceipt = async () => {
    if (!order) return;
    setReceiptLoading(true);
    try {
      const generated = await createOrderReceipt(order.id);
      setReceipt(generated);
      setReceiptModalOpen(true);
    } catch (value) {
      toast(mutationErrorMessage(value, "No se pudo preparar el recibo."), "warning");
    } finally {
      setReceiptLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!order || saving) return;
    if (
      !window.confirm(
        `¿Eliminar el pedido ${order.document_number}? Esta acción solo está disponible si no tiene pagos, recibos ni una cotización de origen.`,
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await deleteOrder(order.id, order.revision);
      toast("Pedido eliminado.", "success");
      onChanged();
      onBack();
    } catch (value) {
      toast(
        value instanceof OrderMutationError && value.code === "REVISION_CONFLICT"
          ? "El pedido cambió. Recarga la versión vigente e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo eliminar el pedido."),
        "warning",
      );
      await load();
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page order-detail">
        <section className="page__panel orders-state" role="status">
          Cargando pedido…
        </section>
      </div>
    );
  }
  if (error || !order) {
    return (
      <div className="page order-detail">
        <Button variant="secondary" onClick={onBack}>
          <ArrowLeft size={15} aria-hidden="true" /> Volver
        </Button>
        <section className="page__panel orders-state" role="alert">
          <p>{error ?? "Pedido no encontrado."}</p>
          <Button onClick={() => void load()}>
            <RefreshCw size={16} aria-hidden="true" /> Reintentar
          </Button>
        </section>
      </div>
    );
  }
  const paymentBalance: OrderBalanceSnapshot = paymentState.balance ?? {
    total_minor: order.total_minor,
    paid_minor: order.paid_minor,
    balance_minor: order.balance_minor,
    currency: "USD",
  };

  return (
    <>
      <OrderDetailContent
        order={order}
        onBack={onBack}
        onEdit={onEdit}
        onStatus={(status) => {
          if (status === "done") {
            setDoneReminderOpen(true);
            return;
          }
          if (status === "delivered" && paymentBalance.balance_minor > 0) {
            setDeliverBalanceOpen(true);
            return;
          }
          void mutate(
            () => setOrderStatus(order.id, order.revision, status),
            status === "pending" ? "Pedido devuelto a pendiente." : "Pedido entregado.",
          );
        }}
        onCut={() =>
          void mutate(
            () => setOrderCutRequested(order.id, order.revision, !order.cut_requested),
            order.cut_requested ? "Solicitud de corte retirada." : "Corte solicitado.",
          )
        }
        onDelete={() => void handleDelete()}
        saving={saving}
        paymentState={paymentState}
        onPaymentRetry={() => void loadPayments()}
        onOpenPayment={() => setPaymentModalOpen(true)}
        onReceipt={() => void handleReceipt()}
        receiptLoading={receiptLoading}
      />
      <OrderDoneReminderDialog
        open={doneReminderOpen}
        orderLabel={order.document_number}
        saving={saving}
        onSendNow={() => undefined}
        onNowNo={() => {
          if (saving) return;
          void mutate(
            () => setOrderStatus(order.id, order.revision, "done"),
            "Pedido marcado como hecho. Puedes revisar el recordatorio después del plazo configurado.",
          ).then((success) => {
            if (success) setDoneReminderOpen(false);
          });
        }}
        onCancel={() => {
          if (!saving) setDoneReminderOpen(false);
        }}
      />
      <OrderDeliverBalanceDialog
        open={deliverBalanceOpen}
        orderLabel={order.document_number}
        balanceMinor={paymentBalance.balance_minor}
        saving={saving}
        onConfirm={() => {
          if (saving) return;
          void mutate(
            () => setOrderStatus(order.id, order.revision, "delivered"),
            "Pedido entregado.",
          ).then((success) => {
            if (success) setDeliverBalanceOpen(false);
          });
        }}
        onCancel={() => {
          if (!saving) setDeliverBalanceOpen(false);
        }}
      />
      <OrderPaymentModal
        open={paymentModalOpen}
        onClose={() => setPaymentModalOpen(false)}
        order={order}
        balance={paymentBalance}
        methods={paymentState.methods}
        onSubmit={handlePaymentSubmit}
      />
      {receipt ? (
        <ReceiptPreview
          open={receiptModalOpen}
          onClose={() => setReceiptModalOpen(false)}
          receipt={receipt}
        />
      ) : null}
    </>
  );
}
