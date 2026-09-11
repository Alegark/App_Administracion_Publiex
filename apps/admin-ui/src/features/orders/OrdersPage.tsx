import { useCallback, useEffect, useRef, useState } from "react";

import { Badge, Button, Tabs, useToast } from "@publiex/ui";
import type { MenuItem } from "@publiex/ui";
import { Eye, Pencil, Plus, RefreshCw, Scissors, Trash2 } from "lucide-react";
import type { Order, OrderStatus, OrderSummary } from "@publiex/api-contract";

import { mutationErrorMessage } from "../../app/mutation-guard";
import {
  deleteOrder,
  listOrders,
  OrderMutationError,
  setOrderCutRequested,
  setOrderStatus,
} from "./orders-api";
import {
  filterOrderSummaries,
  formatOrderDate,
  formatOrderMoney,
  orderStatusLabel,
  orderStatusTone,
  type OrderFilter,
} from "./orders-data";
import { OrderDetailPage } from "./OrderDetailPage";
import { NewOrderPage } from "./NewOrderPage";
import { OrderDoneReminderDialog } from "./OrderDoneReminderDialog";
import { OperationalListActions } from "../../components/OperationalListActions";
import "./orders.css";

interface OrderListContentProps {
  readonly orders: readonly OrderSummary[];
  readonly filter: OrderFilter;
  readonly loading: boolean;
  readonly error: string | null;
  readonly onRetry: () => void;
  readonly onCreate: () => void;
  readonly onSelect: (id: string) => void;
  readonly onEdit: (id: string) => void;
  readonly onStatus: (order: OrderSummary, status: OrderStatus) => void;
  readonly onCut: (order: OrderSummary) => void;
  readonly onDelete?: (order: OrderSummary) => void;
}

function orderMenuItems(
  order: OrderSummary,
  onEdit: (id: string) => void,
  onCut: (order: OrderSummary) => void,
  onDelete?: (order: OrderSummary) => void,
): MenuItem[] {
  const items: MenuItem[] = [
    {
      label: "Editar",
      icon: <Pencil size={16} aria-hidden="true" />,
      onSelect: () => onEdit(order.id),
    },
  ];

  if (order.status === "pending") {
    items.push({
      label: order.cut_requested ? "Quitar corte" : "Solicitar corte",
      icon: <Scissors size={16} aria-hidden="true" />,
      onSelect: () => onCut(order),
    });
  }

  if (onDelete) {
    items.push({
      label: "Eliminar",
      icon: <Trash2 size={16} aria-hidden="true" />,
      danger: true,
      separatorBefore: true,
      onSelect: () => onDelete(order),
    });
  }

  return items;
}

export function OrderListContent({
  orders,
  filter,
  loading,
  error,
  onRetry,
  onCreate,
  onSelect,
  onEdit,
  onStatus,
  onCut,
  onDelete,
}: OrderListContentProps) {
  if (loading) {
    return (
      <section className="page__panel orders-state" role="status" aria-live="polite">
        Cargando pedidos…
      </section>
    );
  }
  if (error) {
    return (
      <section className="page__panel orders-state" role="alert">
        <p>{error}</p>
        <Button onClick={onRetry}>
          <RefreshCw size={16} aria-hidden="true" /> Reintentar
        </Button>
      </section>
    );
  }

  const visible = filterOrderSummaries(orders, filter);
  if (visible.length === 0) {
    return (
      <section className="page__panel orders-state">
        <h2>No hay pedidos en este estado</h2>
        <p>Los pedidos nuevos aparecerán aquí cuando se guarden.</p>
        <Button onClick={onCreate}>
          <Plus size={16} aria-hidden="true" /> Crear pedido
        </Button>
      </section>
    );
  }

  return (
    <div className="operational-list-container">
      <section className="page__panel orders-list-panel" aria-label="Lista de pedidos">
        <div className="data-list__head orders-list__row" aria-hidden="true">
          <span>Pedido y cliente</span>
          <span>Estado</span>
          <span>Importe</span>
          <span>Acciones</span>
        </div>
        <ul className="data-list">
          {visible.map((order) => (
            <li key={order.id} className="data-list__row orders-list__row">
              <div
                className="data-row__main operational-list__document"
                data-label="Pedido y cliente"
              >
                <div className="operational-list__document-heading">
                  <strong>{order.document_number}</strong>
                  <span className="data-row__hint">Pedido</span>
                </div>
                <span className="operational-list__document-customer">
                  {order.customer_name_snapshot?.trim() || "Pendiente por escoger"}
                </span>
                <span className="operational-list__document-meta">
                  {formatOrderDate(order.business_date)} · {order.item_count}{" "}
                  {order.item_count === 1 ? "línea" : "líneas"} · Rev. {order.revision}
                </span>
              </div>
              <div className="data-row__cell orders-list__status" data-label="Estado">
                <div className="orders-list__badges">
                  <Badge tone={orderStatusTone[order.status]}>
                    {orderStatusLabel[order.status]}
                  </Badge>
                  {order.cut_requested ? <Badge tone="warning">Corte solicitado</Badge> : null}
                </div>
              </div>
              <div className="data-row__main orders-list__money" data-label="Importe">
                <span className="operational-list__money-total">
                  <span>Total</span>
                  <strong>{formatOrderMoney(order.total_minor)}</strong>
                </span>
                <span className="operational-list__money-balance">
                  <span>Saldo</span>
                  <strong>{formatOrderMoney(order.balance_minor)}</strong>
                </span>
              </div>
              <div className="data-row__actions" data-label="Acciones">
                <OperationalListActions
                  menuLabel={`Más acciones del pedido ${order.document_number}`}
                  menuItems={orderMenuItems(order, onEdit, onCut, onDelete)}
                  primary={
                    <>
                      <Button
                        className="operational-list__view"
                        size="sm"
                        variant="secondary"
                        onClick={() => onSelect(order.id)}
                      >
                        <Eye size={14} aria-hidden="true" /> Ver
                      </Button>
                      {order.status === "pending" ? (
                        <Button
                          className="operational-list__next"
                          size="sm"
                          variant="secondary"
                          onClick={() => onStatus(order, "done")}
                        >
                          Marcar hecho
                        </Button>
                      ) : order.status === "done" ? (
                        <Button
                          className="operational-list__next"
                          size="sm"
                          variant="secondary"
                          onClick={() => onStatus(order, "delivered")}
                        >
                          Entregar
                        </Button>
                      ) : null}
                    </>
                  }
                />
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

interface OrdersPageProps {
  readonly onNavigate: (module: string) => void;
  readonly initialOrderId?: string | null;
}

const FILTERS = [
  { id: "pending", label: "Pendientes" },
  { id: "done", label: "Hechos" },
  { id: "delivered", label: "Entregados" },
  { id: "all", label: "Todos" },
] as const;

export function OrdersPage({ onNavigate, initialOrderId = null }: OrdersPageProps) {
  const { toast } = useToast();
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [filter, setFilter] = useState<OrderFilter>("pending");
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [editingOrder, setEditingOrder] = useState<string | null>(null);
  const [doneReminderOrder, setDoneReminderOrder] = useState<OrderSummary | null>(null);
  const [doneReminderSaving, setDoneReminderSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadSequence = useRef(0);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    const requestId = ++loadSequence.current;
    if (!mounted.current) return;
    setLoading(true);
    setError(null);
    try {
      const result = await listOrders();
      if (mounted.current && requestId === loadSequence.current) setOrders(result);
    } catch {
      if (mounted.current && requestId === loadSequence.current)
        setError("No se pudieron cargar los pedidos.");
    } finally {
      if (mounted.current && requestId === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    return () => {
      mounted.current = false;
      loadSequence.current += 1;
    };
  }, [load]);

  useEffect(() => {
    if (initialOrderId) setSelectedOrder(initialOrderId);
  }, [initialOrderId]);

  const replaceSummary = (updated: Order) => {
    setOrders((current) =>
      current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
    );
  };

  const handleStatus = async (order: OrderSummary, status: OrderStatus): Promise<boolean> => {
    try {
      replaceSummary(await setOrderStatus(order.id, order.revision, status));
      toast(
        status === "done"
          ? "Pedido marcado como hecho. Puedes revisar el recordatorio después del plazo configurado."
          : status === "pending"
            ? "Pedido devuelto a pendiente."
            : "Pedido entregado.",
        "success",
      );
      return true;
    } catch (value) {
      toast(
        value instanceof OrderMutationError && value.code === "REVISION_CONFLICT"
          ? "El pedido cambió. Recarga la lista e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo cambiar el estado del pedido."),
        "warning",
      );
      await load();
      return false;
    }
  };

  const requestStatus = (order: OrderSummary, status: OrderStatus) => {
    if (status === "done") {
      setDoneReminderOrder(order);
      return;
    }
    void handleStatus(order, status);
  };

  const confirmDone = () => {
    const order = doneReminderOrder;
    if (!order || doneReminderSaving) return;
    setDoneReminderSaving(true);
    void handleStatus(order, "done")
      .then((success) => {
        if (success) setDoneReminderOrder(null);
      })
      .finally(() => setDoneReminderSaving(false));
  };

  const handleCut = async (order: OrderSummary) => {
    try {
      replaceSummary(await setOrderCutRequested(order.id, order.revision, !order.cut_requested));
      toast(order.cut_requested ? "Solicitud de corte retirada." : "Corte solicitado.", "success");
    } catch (value) {
      toast(
        value instanceof OrderMutationError && value.code === "REVISION_CONFLICT"
          ? "El pedido cambió. Recarga la lista e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo actualizar el corte."),
        "warning",
      );
      await load();
    }
  };

  const handleDelete = async (order: OrderSummary) => {
    if (
      !window.confirm(
        `¿Eliminar el pedido ${order.document_number}? Esta acción solo está disponible si no tiene pagos, recibos ni una cotización de origen.`,
      )
    ) {
      return;
    }
    try {
      await deleteOrder(order.id, order.revision);
      setOrders((current) => current.filter((item) => item.id !== order.id));
      toast("Pedido eliminado.", "success");
    } catch (value) {
      toast(
        value instanceof OrderMutationError && value.code === "REVISION_CONFLICT"
          ? "El pedido cambió. Recarga la lista e inténtalo de nuevo."
          : mutationErrorMessage(value, "No se pudo eliminar el pedido."),
        "warning",
      );
      await load();
    }
  };

  if (editingOrder) {
    return (
      <NewOrderPage
        mode="pedido"
        orderId={editingOrder}
        onBack={() => setEditingOrder(null)}
        onSaved={() => {
          setEditingOrder(null);
          void load();
        }}
      />
    );
  }
  if (selectedOrder) {
    return (
      <OrderDetailPage
        orderId={selectedOrder}
        onBack={() => setSelectedOrder(null)}
        onEdit={() => {
          setSelectedOrder(null);
          setEditingOrder(selectedOrder);
        }}
        onChanged={() => void load()}
      />
    );
  }

  return (
    <>
      <div className="page orders-page">
        <header className="page__header">
          <div className="page__heading">
            <h1>Pedidos</h1>
            <p>Operación y seguimiento de pedidos guardados</p>
          </div>
          <div className="page__actions">
            <Button onClick={() => onNavigate("Nuevo pedido")}>
              <Plus size={16} strokeWidth={2.4} aria-hidden="true" /> Nuevo pedido
            </Button>
          </div>
        </header>
        <Tabs
          tabs={FILTERS}
          value={filter}
          onChange={(id) => setFilter(id as OrderFilter)}
          aria-label="Filtrar pedidos"
        />
        <OrderListContent
          orders={orders}
          filter={filter}
          loading={loading}
          error={error}
          onRetry={() => void load()}
          onCreate={() => onNavigate("Nuevo pedido")}
          onSelect={setSelectedOrder}
          onEdit={setEditingOrder}
          onStatus={requestStatus}
          onCut={(order) => void handleCut(order)}
          onDelete={(order) => void handleDelete(order)}
        />
      </div>
      <OrderDoneReminderDialog
        open={doneReminderOrder !== null}
        orderLabel={doneReminderOrder?.document_number ?? ""}
        saving={doneReminderSaving}
        onSendNow={() => undefined}
        onNowNo={confirmDone}
        onCancel={() => {
          if (!doneReminderSaving) setDoneReminderOrder(null);
        }}
      />
    </>
  );
}
