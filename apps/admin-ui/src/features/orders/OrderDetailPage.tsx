import { useCallback, useEffect, useRef, useState } from "react";

import { Badge, Button, useToast } from "@publiex/ui";
import { ArrowLeft, CheckCircle2, Pencil, RefreshCw, Scissors } from "lucide-react";
import type { Order, OrderStatus } from "@publiex/api-contract";

import { getOrder, OrderMutationError, setOrderCutRequested, setOrderStatus } from "./orders-api";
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
}

export function OrderDetailContent({
  order,
  onBack,
  onEdit,
  onStatus,
  onCut,
  saving,
}: OrderDetailContentProps) {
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
            {order.business_date} · {order.customer_name_snapshot}
          </p>
        </div>
        <div className="page__actions order-detail__actions">
          <Button variant="secondary" onClick={onEdit} disabled={saving}>
            <Pencil size={15} aria-hidden="true" /> Editar
          </Button>
        </div>
      </header>

      <div className="order-detail__grid">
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
                <dt>Saldo</dt>
                <dd>{formatOrderMoney(order.balance_minor)}</dd>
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
            </div>
          </section>
          <section className="page__panel order-detail__summary">
            <h2>Cliente y condiciones</h2>
            <dl className="order-detail__list">
              <div>
                <dt>Nombre</dt>
                <dd>{order.customer_name_snapshot}</dd>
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

export function OrderDetailPage({ orderId, onBack, onEdit, onChanged }: OrderDetailPageProps) {
  const { toast } = useToast();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const loadSequence = useRef(0);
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

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      loadSequence.current += 1;
    };
  }, [load]);

  const mutate = async (action: () => Promise<Order>, message: string) => {
    if (!order) return;
    setSaving(true);
    try {
      setOrder(await action());
      toast(message, "success");
      onChanged();
    } catch (value) {
      toast(
        value instanceof OrderMutationError && value.code === "REVISION_CONFLICT"
          ? "El pedido cambió. Recarga la versión vigente e inténtalo de nuevo."
          : "No se pudo actualizar el pedido.",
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
  return (
    <OrderDetailContent
      order={order}
      onBack={onBack}
      onEdit={onEdit}
      onStatus={(status) =>
        void mutate(
          () => setOrderStatus(order.id, order.revision, status),
          status === "done" ? "Pedido marcado como hecho." : "Pedido entregado.",
        )
      }
      onCut={() =>
        void mutate(
          () => setOrderCutRequested(order.id, order.revision, !order.cut_requested),
          order.cut_requested ? "Solicitud de corte retirada." : "Corte solicitado.",
        )
      }
      saving={saving}
    />
  );
}
