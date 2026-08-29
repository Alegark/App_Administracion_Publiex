export interface PaymentVesRemainderLog {
  readonly event: "payment.ves_remainder";
  readonly request_id: string;
  readonly order_id: string;
  readonly remainder_minor_ves: number;
}

/**
 * Emits the small allowlisted set of operational fields needed for this event.
 * Do not widen this input to an arbitrary record: Worker logs must not receive
 * request bodies, credentials or customer contact data.
 */
export function logPaymentVesRemainder(input: {
  readonly requestId: string;
  readonly orderId: string;
  readonly remainderMinorVes: number;
}): void {
  const entry: PaymentVesRemainderLog = {
    event: "payment.ves_remainder",
    request_id: input.requestId,
    order_id: input.orderId,
    remainder_minor_ves: input.remainderMinorVes,
  };

  console.warn(JSON.stringify(entry));
}
