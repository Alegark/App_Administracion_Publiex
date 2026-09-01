import type { Payment, PaymentCurrency } from "@publiex/api-contract";

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

const vesFormatter = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatPaymentAmount(payment: Pick<Payment, "amount_minor" | "currency">): string {
  if (!Number.isSafeInteger(payment.amount_minor) || payment.amount_minor < 0) return "—";
  if (payment.currency === "VES") {
    return `${vesFormatter.format(payment.amount_minor / 100)} BsF`;
  }
  return usdFormatter.format(payment.amount_minor / 100);
}

export function formatPaymentDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("es-VE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatPaymentMinor(value: number, currency: PaymentCurrency = "USD"): string {
  if (!Number.isSafeInteger(value) || value < 0) return "—";
  return currency === "VES"
    ? `${vesFormatter.format(value / 100)} BsF`
    : usdFormatter.format(value / 100);
}
