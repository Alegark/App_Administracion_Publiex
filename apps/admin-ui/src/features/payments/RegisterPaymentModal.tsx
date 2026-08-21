import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Button, Input, Modal, Select, useToast } from "@publiex/ui";
import { Check, ChevronDown } from "lucide-react";

import { MoneyText } from "../../app/currency";
import { orders } from "../orders/orders-data";
import "./register-payment.css";

export interface RegisteredPayment {
  id: string;
  order: string;
  customer: string;
  amount: number;
  method: string;
  date: string;
}

interface RegisterPaymentModalProps {
  open: boolean;
  onClose: () => void;
  presetOrderId?: string;
  onRegister: (payment: RegisteredPayment) => void;
}

const METHODS = ["Efectivo", "Transferencia", "Pago móvil", "Tarjeta", "Otro"] as const;
const METHOD_CLOSE_MS = 150;
type MethodPhase = "closed" | "open" | "closing";

function parseUsd(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function RegisterPaymentModal({
  open,
  onClose,
  presetOrderId,
  onRegister,
}: RegisterPaymentModalProps) {
  const { toast } = useToast();
  const [orderId, setOrderId] = useState(presetOrderId ?? "");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<string>("Efectivo");
  const [methodPhase, setMethodPhase] = useState<MethodPhase>("closed");
  const [methodRect, setMethodRect] = useState<DOMRect | null>(null);
  const methodRef = useRef<HTMLDivElement>(null);
  const methodListRef = useRef<HTMLDivElement>(null);
  const methodCloseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const methodOpen = methodPhase === "open";
  const methodMounted = methodPhase !== "closed";

  const clearMethodCloseTimer = useCallback(() => {
    if (methodCloseTimerRef.current) {
      clearTimeout(methodCloseTimerRef.current);
      methodCloseTimerRef.current = null;
    }
  }, []);

  const closeMethod = useCallback(() => {
    if (methodPhase !== "open") {
      return;
    }
    clearMethodCloseTimer();
    setMethodPhase("closing");
    methodCloseTimerRef.current = setTimeout(() => {
      methodCloseTimerRef.current = null;
      setMethodPhase("closed");
    }, METHOD_CLOSE_MS);
  }, [clearMethodCloseTimer, methodPhase]);

  useEffect(() => () => clearMethodCloseTimer(), [clearMethodCloseTimer]);

  useEffect(() => {
    if (!open) {
      clearMethodCloseTimer();
      setMethodPhase("closed");
    }
  }, [clearMethodCloseTimer, open]);

  useEffect(() => {
    if (!methodOpen) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!methodRef.current?.contains(target) && !methodListRef.current?.contains(target)) {
        closeMethod();
      }
    };
    const handleScroll = () => closeMethod();
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [closeMethod, methodOpen]);

  const pendingWithBalance = useMemo(() => orders.filter((order) => order.balance !== "$0"), []);

  const selectedOrder = useMemo(
    () => pendingWithBalance.find((order) => order.id === orderId) ?? null,
    [orderId, pendingWithBalance],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    if (presetOrderId) {
      const order = pendingWithBalance.find((item) => item.id === presetOrderId);
      if (order) {
        setOrderId(order.id);
        const parsed = Number.parseFloat(order.balance.replace(/[^0-9.-]/g, ""));
        setAmount(Number.isFinite(parsed) ? String(parsed) : "");
      }
    } else {
      setOrderId("");
      setAmount("");
    }
  }, [open, presetOrderId, pendingWithBalance]);

  const selectOrder = (id: string) => {
    setOrderId(id);
    const order = pendingWithBalance.find((item) => item.id === id);
    if (order) {
      const parsed = Number.parseFloat(order.balance.replace(/[^0-9.-]/g, ""));
      setAmount(Number.isFinite(parsed) ? String(parsed) : "");
    }
  };

  const register = () => {
    if (!selectedOrder) {
      toast("Selecciona el pedido al que corresponde el pago.", "warning");
      return;
    }
    const value = parseUsd(amount);
    if (value <= 0) {
      toast("Escribe un monto válido mayor a cero.", "warning");
      return;
    }
    onRegister({
      id: `pago-${Date.now().toString().slice(-4)}`,
      order: selectedOrder.id,
      customer: selectedOrder.customer,
      amount: value,
      method,
      date: "ahora",
    });
    toast(`Pago de ${method} por ${selectedOrder.id} registrado.`, "success");
    setAmount("");
    onClose();
  };

  const openMethod = () => {
    const rect = methodRef.current?.getBoundingClientRect();
    if (!rect) {
      return;
    }
    setMethodRect(rect);
    clearMethodCloseTimer();
    setMethodPhase("open");
  };

  const methodStyle = (() => {
    if (!methodRect) {
      return undefined;
    }
    const spaceBelow = window.innerHeight - methodRect.bottom - 8;
    const spaceAbove = methodRect.top - 8;
    const openUp = spaceBelow < 220 && spaceAbove > spaceBelow;
    return openUp
      ? {
          left: methodRect.left,
          width: methodRect.width,
          bottom: window.innerHeight - methodRect.top + 6,
        }
      : {
          left: methodRect.left,
          width: methodRect.width,
          top: methodRect.bottom + 6,
        };
  })();

  return (
    <Modal open={open} onClose={onClose} title="Registrar pago">
      <div className="register-payment">
        {presetOrderId ? (
          <div className="register-payment__preset">
            <span className="register-payment__label">Pedido</span>
            <strong>{selectedOrder?.id ?? presetOrderId}</strong>
            <span>
              {selectedOrder?.customer} · Saldo <MoneyText value={selectedOrder?.balance ?? "$0"} />
            </span>
          </div>
        ) : (
          <Select
            label="Pedido"
            value={orderId}
            onChange={(event) => selectOrder(event.target.value)}
          >
            <option value="">Selecciona un pedido...</option>
            {pendingWithBalance.map((order) => (
              <option key={order.id} value={order.id}>
                {order.id} · {order.customer} · Saldo {order.balance}
              </option>
            ))}
          </Select>
        )}

        <Input
          label="Monto (USD)"
          placeholder="0.00"
          inputMode="decimal"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />

        <div className="register-payment__field">
          <span className="register-payment__field-label">Método</span>
          <div ref={methodRef} className="register-payment__method">
            <button
              type="button"
              className="register-payment__method-trigger"
              aria-haspopup="listbox"
              aria-expanded={methodOpen}
              onClick={() => {
                if (methodOpen) {
                  closeMethod();
                } else {
                  openMethod();
                }
              }}
            >
              <span>{method}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {methodMounted && methodStyle
              ? createPortal(
                  <div
                    ref={methodListRef}
                    className={`register-payment__method-list${
                      methodPhase === "closing" ? " register-payment__method-list--closing" : ""
                    }`}
                    style={methodStyle}
                    role="listbox"
                    aria-label="Método de pago"
                    aria-hidden={methodPhase === "closing"}
                  >
                    {METHODS.map((item) => (
                      <button
                        key={item}
                        type="button"
                        role="option"
                        aria-selected={method === item}
                        className={`register-payment__method-option ${
                          method === item ? "register-payment__method-option--active" : ""
                        }`.trim()}
                        onClick={() => {
                          setMethod(item);
                          clearMethodCloseTimer();
                          setMethodPhase("closed");
                        }}
                      >
                        <span>{item}</span>
                        {method === item ? <Check size={15} aria-hidden="true" /> : null}
                      </button>
                    ))}
                  </div>,
                  document.body,
                )
              : null}
          </div>
        </div>

        <div className="register-payment__footer">
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={register}>Registrar pago</Button>
        </div>
      </div>
    </Modal>
  );
}
