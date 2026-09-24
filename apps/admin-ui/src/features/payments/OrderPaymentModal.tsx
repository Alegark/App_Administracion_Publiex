import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type {
  CreatePaymentRequest,
  Order,
  OrderBalanceSnapshot,
  Payment,
  PaymentCurrency,
  PaymentMethod,
} from "@publiex/api-contract";
import { Button, Input, Modal, Textarea, useToast } from "@publiex/ui";
import { Check, ChevronDown } from "lucide-react";

import { EXCHANGE_RATE } from "../../app/currency-utils";
import { mutationErrorMessage } from "../../app/mutation-guard";
import { getWebsiteRate } from "../web/web-api";
import { PaymentApiError } from "./payments-api";
import "./register-payment.css";

interface OrderPaymentModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly order: Pick<Order, "id" | "document_number" | "customer_name_snapshot">;
  readonly balance: OrderBalanceSnapshot;
  readonly methods: readonly PaymentMethod[];
  readonly onSubmit: (input: CreatePaymentRequest) => Promise<Payment>;
}

const currencyLabels: Record<PaymentCurrency, string> = {
  USD: "USD",
  VES: "BsF",
};

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const vesFormatter = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const FALLBACK_EXCHANGE_RATE = EXCHANGE_RATE.toFixed(2);

function formatRateFromMinor(vesMinorPerUsd: number): string {
  return (vesMinorPerUsd / 100).toFixed(2);
}

function parseMinor(value: string): number | null {
  const normalized = value.trim().replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  const minor = Number(`${whole}${fraction.padEnd(2, "0")}`);
  return Number.isSafeInteger(minor) ? minor : null;
}

function minorToDecimal(value: bigint | number): string {
  const minor = BigInt(value);
  return `${minor / 100n}.${String(minor % 100n).padStart(2, "0")}`;
}

// Ceil VES cents: Worker credits floor(VES * 100 / rate) USD; floor here would leave 1¢ unpaid.
function suggestedAmount(
  balanceMinorUsd: number,
  currency: PaymentCurrency,
  exchangeRate: string,
): string {
  if (balanceMinorUsd <= 0) return "";
  if (currency === "USD") return minorToDecimal(balanceMinorUsd);
  const rateMinor = parseMinor(exchangeRate);
  if (rateMinor === null || rateMinor <= 0) return "";
  return minorToDecimal((BigInt(balanceMinorUsd) * BigInt(rateMinor) + 99n) / 100n);
}

function formatMinor(value: number, currency: PaymentCurrency): string {
  if (!Number.isSafeInteger(value) || value < 0) return "—";
  return currency === "VES"
    ? `${vesFormatter.format(value / 100)} BsF`
    : usdFormatter.format(value / 100);
}

function paymentAttemptFingerprint(input: Omit<CreatePaymentRequest, "idempotency_key">): string {
  return JSON.stringify({
    order_id: input.order_id,
    currency: input.currency,
    amount_minor: input.amount_minor,
    method_code: input.method_code,
    reference: input.reference,
    note: input.note,
    exchange_rate_minor_per_usd: input.exchange_rate_minor_per_usd ?? null,
  });
}

function errorMessage(error: unknown): string {
  if (error instanceof PaymentApiError) {
    if (error.code === "PAYMENT_EXCEEDS_BALANCE") {
      return "El monto supera el saldo pendiente. Revisa el importe e inténtalo nuevamente.";
    }
    if (error.code === "UNAUTHORIZED") {
      return "Tu sesión ya no está autorizada. Vuelve a iniciar sesión e inténtalo nuevamente.";
    }
    if (error.code === "VALIDATION_ERROR") {
      return "Revisa el monto, la moneda, el método y la tasa indicada.";
    }
  }
  return mutationErrorMessage(
    error,
    "No se pudo registrar el pago. No se aplicaron cambios; inténtalo nuevamente.",
  );
}

export function OrderPaymentModal({
  open,
  onClose,
  order,
  balance,
  methods,
  onSubmit,
}: OrderPaymentModalProps) {
  const { toast } = useToast();
  const availableCurrencies = useMemo<PaymentCurrency[]>(() => {
    const currencies = new Set(methods.map((method) => method.currency));
    return (["USD", "VES"] as const).filter((currency) => currencies.has(currency));
  }, [methods]);
  const firstCurrency = availableCurrencies[0] ?? "USD";
  const [currency, setCurrency] = useState<PaymentCurrency>(firstCurrency);
  const [methodCode, setMethodCode] = useState("");
  const [amount, setAmount] = useState("");
  const [exchangeRate, setExchangeRate] = useState(FALLBACK_EXCHANGE_RATE);
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [methodOpen, setMethodOpen] = useState(false);
  const [methodRect, setMethodRect] = useState<DOMRect | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeMethodIndex, setActiveMethodIndex] = useState(0);
  const methodRef = useRef<HTMLDivElement>(null);
  const methodListRef = useRef<HTMLDivElement>(null);
  const methodTriggerRef = useRef<HTMLButtonElement>(null);
  const idempotencyKeyRef = useRef<string | null>(null);
  const idempotencyFingerprintRef = useRef<string | null>(null);
  const amountEditedRef = useRef(false);
  const rateEditedRef = useRef(false);
  const currencyRef = useRef<PaymentCurrency>(firstCurrency);

  const currencyMethods = useMemo(
    () => methods.filter((method) => method.currency === currency),
    [currency, methods],
  );
  const selectedMethod = useMemo(
    () => currencyMethods.find((method) => method.code === methodCode) ?? currencyMethods[0],
    [currencyMethods, methodCode],
  );

  useEffect(() => {
    if (!open) return;
    const initialCurrency = availableCurrencies[0] ?? "USD";
    const initialMethods = methods.filter((method) => method.currency === initialCurrency);
    const initialRate = FALLBACK_EXCHANGE_RATE;
    amountEditedRef.current = false;
    rateEditedRef.current = false;
    currencyRef.current = initialCurrency;
    setCurrency(initialCurrency);
    setMethodCode(initialMethods[0]?.code ?? "");
    setAmount(suggestedAmount(balance.balance_minor, initialCurrency, initialRate));
    setExchangeRate(initialRate);
    setReference("");
    setNote("");
    setMethodOpen(false);
    setMethodRect(null);
    setActiveMethodIndex(0);
    setSubmitting(false);
    setError(null);
    idempotencyKeyRef.current = null;
    idempotencyFingerprintRef.current = null;

    let cancelled = false;
    void getWebsiteRate()
      .then((response) => {
        if (cancelled || !response.current) return;
        const rate = formatRateFromMinor(response.current.ves_minor_per_usd);
        if (!rateEditedRef.current) {
          setExchangeRate(rate);
        }
        if (!amountEditedRef.current && !rateEditedRef.current && currencyRef.current === "VES") {
          setAmount(suggestedAmount(balance.balance_minor, "VES", rate));
        }
      })
      .catch(() => {
        // Fallback EXCHANGE_RATE already applied as initial value.
      });

    return () => {
      cancelled = true;
    };
  }, [availableCurrencies, balance.balance_minor, methods, open]);

  useEffect(() => {
    if (!methodOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!methodRef.current?.contains(target) && !methodListRef.current?.contains(target)) {
        setMethodOpen(false);
      }
    };
    const handleScroll = () => setMethodOpen(false);
    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("scroll", handleScroll, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("scroll", handleScroll, true);
    };
  }, [methodOpen]);

  useEffect(() => {
    if (!methodOpen) return;
    methodListRef.current?.focus();
  }, [methodOpen]);

  const selectCurrency = (next: PaymentCurrency) => {
    setCurrency(next);
    currencyRef.current = next;
    const nextMethod = methods.find((method) => method.currency === next);
    setMethodCode(nextMethod?.code ?? "");
    setActiveMethodIndex(0);
    setAmount(suggestedAmount(balance.balance_minor, next, exchangeRate));
    amountEditedRef.current = false;
    setMethodOpen(false);
    setError(null);
  };

  const openMethod = () => {
    const rect = methodRef.current?.getBoundingClientRect();
    if (!rect) return;
    setMethodRect(rect);
    const selectedIndex = currencyMethods.findIndex(
      (method) => method.code === selectedMethod?.code,
    );
    setActiveMethodIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setMethodOpen(true);
  };

  const selectMethod = (index: number) => {
    const method = currencyMethods[index];
    if (!method) return;
    setMethodCode(method.code);
    setActiveMethodIndex(index);
    setMethodOpen(false);
    methodTriggerRef.current?.focus();
  };

  const handleMethodTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (submitting || currencyMethods.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!methodOpen) {
        openMethod();
        return;
      }
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveMethodIndex(
        (current) => (current + delta + currencyMethods.length) % currencyMethods.length,
      );
    }
    if (event.key === "Escape" && methodOpen) {
      event.preventDefault();
      setMethodOpen(false);
    }
  };

  const handleMethodListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (currencyMethods.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      setActiveMethodIndex(
        (current) => (current + delta + currencyMethods.length) % currencyMethods.length,
      );
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      selectMethod(activeMethodIndex);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setMethodOpen(false);
      methodTriggerRef.current?.focus();
    }
  };

  const methodStyle = (() => {
    if (!methodRect) return undefined;
    const spaceBelow = window.innerHeight - methodRect.bottom - 8;
    const spaceAbove = methodRect.top - 8;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;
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

  const submit = async () => {
    if (!selectedMethod) {
      setError("No hay un método activo para la moneda seleccionada.");
      return;
    }
    if (balance.balance_minor <= 0) {
      setError("Este pedido ya no tiene saldo pendiente.");
      return;
    }
    const amountMinor = parseMinor(amount);
    if (amountMinor === null || amountMinor <= 0) {
      setError("Escribe un monto válido con hasta dos decimales.");
      return;
    }
    const rateMinor = currency === "VES" ? parseMinor(exchangeRate) : null;
    if (currency === "VES" && (rateMinor === null || rateMinor <= 0)) {
      setError("Indica una tasa válida con hasta dos decimales.");
      return;
    }

    const inputWithoutKey: Omit<CreatePaymentRequest, "idempotency_key"> = {
      order_id: order.id,
      currency,
      amount_minor: amountMinor,
      method_code: selectedMethod.code,
      reference: reference.trim() || null,
      note: note.trim() || null,
      ...(currency === "VES" ? { exchange_rate_minor_per_usd: rateMinor } : {}),
    };
    const fingerprint = paymentAttemptFingerprint(inputWithoutKey);
    if (idempotencyFingerprintRef.current !== fingerprint || idempotencyKeyRef.current === null) {
      idempotencyFingerprintRef.current = fingerprint;
      idempotencyKeyRef.current = crypto.randomUUID();
    }
    const input: CreatePaymentRequest = {
      ...inputWithoutKey,
      idempotency_key: idempotencyKeyRef.current,
    };

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(input);
      toast("Pago registrado correctamente.", "success");
      idempotencyKeyRef.current = null;
      idempotencyFingerprintRef.current = null;
      onClose();
    } catch (value) {
      setError(errorMessage(value));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={submitting ? () => undefined : onClose}
      title="Registrar pago"
      className="order-payment-modal-shell"
      footer={
        <div className="register-payment__footer">
          <Button variant="secondary" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void submit()} disabled={submitting || methods.length === 0}>
            {submitting ? "Guardando…" : "Registrar pago"}
          </Button>
        </div>
      }
    >
      <div className="order-payment-modal">
        <div className="order-payment-modal__order">
          <span className="register-payment__label">Pedido</span>
          <strong>{order.document_number}</strong>
          <span>
            {order.customer_name_snapshot ?? "Sin cliente asignado"} · Saldo{" "}
            {formatMinor(balance.balance_minor, "USD")}
          </span>
        </div>

        <div className="order-payment-modal__field">
          <span className="register-payment__field-label">Moneda</span>
          <div className="order-payment-modal__segmented" role="group" aria-label="Moneda del pago">
            {(["USD", "VES"] as const).map((item) => {
              const enabled = availableCurrencies.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  className={
                    currency === item ? "order-payment-modal__currency--active" : undefined
                  }
                  aria-pressed={currency === item}
                  disabled={!enabled || submitting}
                  onClick={() => selectCurrency(item)}
                >
                  {currencyLabels[item]}
                </button>
              );
            })}
          </div>
        </div>

        <Input
          label={`Monto (${currencyLabels[currency]})`}
          placeholder="0.00"
          inputMode="decimal"
          value={amount}
          onChange={(event) => {
            setAmount(event.target.value);
            amountEditedRef.current = true;
          }}
          hint="Se aceptan hasta dos decimales."
          disabled={submitting || balance.balance_minor <= 0}
        />

        {currency === "VES" ? (
          <Input
            label="Tasa aplicada (BsF por USD)"
            placeholder="100.50"
            inputMode="decimal"
            value={exchangeRate}
            onChange={(event) => {
              setExchangeRate(event.target.value);
              rateEditedRef.current = true;
              if (amountEditedRef.current) return;
              const next = suggestedAmount(balance.balance_minor, "VES", event.target.value);
              if (next !== "") setAmount(next);
            }}
            hint="Se guarda como snapshot histórico de este pago."
            disabled={submitting}
          />
        ) : null}

        <div className="order-payment-modal__field">
          <span className="register-payment__field-label">Método</span>
          <div ref={methodRef} className="register-payment__method">
            <button
              type="button"
              ref={methodTriggerRef}
              className="register-payment__method-trigger"
              aria-haspopup="listbox"
              aria-expanded={methodOpen}
              aria-controls="order-payment-method-list"
              disabled={submitting || currencyMethods.length === 0}
              onKeyDown={handleMethodTriggerKeyDown}
              onClick={() => (methodOpen ? setMethodOpen(false) : openMethod())}
            >
              <span>{selectedMethod?.label ?? "Sin método activo"}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
            {methodOpen && methodStyle
              ? createPortal(
                  <div
                    ref={methodListRef}
                    id="order-payment-method-list"
                    className="register-payment__method-list"
                    style={methodStyle}
                    role="listbox"
                    aria-label="Método de pago"
                    aria-activedescendant={
                      currencyMethods[activeMethodIndex]
                        ? `order-payment-method-option-${currencyMethods[activeMethodIndex].code}`
                        : undefined
                    }
                    tabIndex={-1}
                    onKeyDown={handleMethodListKeyDown}
                  >
                    {currencyMethods.map((item, index) => (
                      <button
                        key={item.code}
                        type="button"
                        id={`order-payment-method-option-${item.code}`}
                        role="option"
                        aria-selected={selectedMethod?.code === item.code}
                        tabIndex={-1}
                        className={`register-payment__method-option ${
                          selectedMethod?.code === item.code
                            ? "register-payment__method-option--active"
                            : ""
                        } ${
                          index === activeMethodIndex
                            ? "register-payment__method-option--focused"
                            : ""
                        }`.trim()}
                        onClick={() => selectMethod(index)}
                      >
                        <span>{item.label}</span>
                        {selectedMethod?.code === item.code ? (
                          <Check size={15} aria-hidden="true" />
                        ) : null}
                      </button>
                    ))}
                  </div>,
                  document.body,
                )
              : null}
          </div>
        </div>

        <Input
          label="Referencia (opcional)"
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          maxLength={120}
          disabled={submitting}
        />

        <Textarea
          label="Nota (opcional)"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={500}
          disabled={submitting}
        />

        {error ? (
          <p className="order-payment-modal__error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
