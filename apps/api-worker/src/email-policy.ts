import type { EmailConsentStatus } from "./email-provider";

/** Retención de eventos de entrega del adaptador de correo, en días calendario. */
export const EMAIL_RETENTION_DAYS = 90 as const;

/** Máximo total de intentos, incluido el primer envío. */
export const EMAIL_MAX_ATTEMPTS = 3 as const;

/** Presupuesto conservador de intentos en una ventana móvil de 24 horas UTC. */
export const EMAIL_DAILY_ATTEMPT_LIMIT = 100 as const;

export const EMAIL_STUCK_AFTER_MINUTES = 15 as const;

const EMAIL_RETRY_DELAYS_MINUTES = [5, 30] as const;
const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

export function emailAttemptWindowStart(nowIso: string): string | null {
  const timestamp = Date.parse(nowIso);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp - DAY_MS).toISOString();
}

export function emailStuckCutoff(nowIso: string): string | null {
  const timestamp = Date.parse(nowIso);
  if (Number.isNaN(timestamp)) return null;
  return new Date(timestamp - EMAIL_STUCK_AFTER_MINUTES * MINUTE_MS).toISOString();
}

export function isEmailSendableConsent(status: EmailConsentStatus): status is "subscribed" {
  return status === "subscribed";
}

/**
 * Calcula la próxima espera después de un intento fallido.
 * `attemptCount` es el número de intento que acaba de terminar.
 */
export function emailRetryAt(attemptCount: number, nowIso: string): string | null {
  if (!Number.isSafeInteger(attemptCount) || attemptCount < 1) return null;
  const delayMinutes = EMAIL_RETRY_DELAYS_MINUTES[attemptCount - 1];
  const timestamp = Date.parse(nowIso);
  if (delayMinutes === undefined || Number.isNaN(timestamp)) return null;
  return new Date(timestamp + delayMinutes * MINUTE_MS).toISOString();
}

export function emailDeliveryEventExpiry(occurredAtIso: string): string {
  const timestamp = Date.parse(occurredAtIso);
  if (Number.isNaN(timestamp)) throw new RangeError("La fecha del evento no es valida.");
  return new Date(timestamp + EMAIL_RETENTION_DAYS * DAY_MS).toISOString();
}
