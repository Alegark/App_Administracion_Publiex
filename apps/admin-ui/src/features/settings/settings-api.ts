import {
  COMPANY_PROFILE_ENDPOINT,
  CONTROL_SETTINGS_ENDPOINT,
  DOCUMENT_SETTINGS_ENDPOINT,
  EXPORT_SETTINGS_ENDPOINT,
  QUOTE_RETENTION_SETTINGS_ENDPOINT,
  PAYMENT_METHOD_SETTINGS_ENDPOINT,
  REMINDER_SETTINGS_ENDPOINT,
  isControlSettingsResponse,
  isCompanyProfileResponse,
  isDocumentSettingsResponse,
  isExportSettingsResponse,
  isPaymentMethodSettingsResponse,
  isReminderSettingsResponse,
  type ControlSettingsResponse,
  type CompanyProfileResponse,
  type DocumentSettingsResponse,
  type ExportSettingsResponse,
  type UpdateCompanyProfileRequest,
  type UpdateDocumentSettingsRequest,
  type UpdateExportSettingsRequest,
  type ReminderSettingsResponse,
  type UpdateReminderSettingsRequest,
  type PaymentMethodSettingsResponse,
  type UpdatePaymentMethodSettingsRequest,
  isQuoteRetentionSettingsResponse,
  type QuoteRetentionSettingsResponse,
  type UpdateQuoteRetentionSettingsRequest,
} from "@publiex/api-contract";
import { fetchMutation } from "../../app/mutation-guard";

export const SETTINGS_KEYS = {
  companyName: "company.name",
  backupEnabled: "preferences.backup_enabled",
} as const;

export const AUTH0_PASSWORD_CHANGE_ENDPOINT = "/auth/change-password";

export type SettingsKey = (typeof SETTINGS_KEYS)[keyof typeof SETTINGS_KEYS];

export class SettingsApiError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "SettingsApiError";
    this.status = status;
    this.code = code;
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

function readErrorCode(body: unknown): string | undefined {
  if (!body || typeof body !== "object") return undefined;
  const error = (body as { error?: unknown }).error;
  if (!error || typeof error !== "object") return undefined;
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : undefined;
}

function settingUrl(key: string): string {
  return `${CONTROL_SETTINGS_ENDPOINT}?key=${encodeURIComponent(key)}`;
}

export async function requestPasswordChange(): Promise<void> {
  const response = await fetchMutation(AUTH0_PASSWORD_CHANGE_ENDPOINT, {
    method: "POST",
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok) {
    throw new SettingsApiError(
      "No se pudo iniciar el cambio de contraseña.",
      response.status,
      readErrorCode(body),
    );
  }
}

export async function getSetting(key: SettingsKey): Promise<ControlSettingsResponse | null> {
  const response = await fetch(settingUrl(key), {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);

  if (response.status === 404) return null;
  if (!response.ok || !isControlSettingsResponse(body) || body.key !== key) {
    throw new SettingsApiError(
      "No se pudo cargar la configuración.",
      response.status,
      readErrorCode(body),
    );
  }

  return body;
}

export async function putSetting(
  key: SettingsKey,
  value: string,
): Promise<ControlSettingsResponse> {
  const response = await fetchMutation(CONTROL_SETTINGS_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({ key, value }),
  });
  const body = await readJson(response);

  if (!response.ok || !isControlSettingsResponse(body) || body.key !== key) {
    throw new SettingsApiError(
      "No se pudo guardar la configuración.",
      response.status,
      readErrorCode(body),
    );
  }

  return body;
}

export async function getCompanyProfile(): Promise<CompanyProfileResponse> {
  const response = await fetchMutation(COMPANY_PROFILE_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isCompanyProfileResponse(body)) {
    throw new SettingsApiError(
      "No se pudo cargar la configuración de empresa.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function putCompanyProfile(
  input: UpdateCompanyProfileRequest,
): Promise<CompanyProfileResponse> {
  const response = await fetchMutation(COMPANY_PROFILE_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isCompanyProfileResponse(body)) {
    throw new SettingsApiError(
      "No se pudo guardar la configuración de empresa.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function getDocumentSettings(): Promise<DocumentSettingsResponse> {
  const response = await fetchMutation(DOCUMENT_SETTINGS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isDocumentSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo cargar la configuración de documentos.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function putDocumentSettings(
  input: UpdateDocumentSettingsRequest,
): Promise<DocumentSettingsResponse> {
  const response = await fetchMutation(DOCUMENT_SETTINGS_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isDocumentSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo guardar la configuración de documentos.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function getReminderSettings(): Promise<ReminderSettingsResponse> {
  const response = await fetchMutation(REMINDER_SETTINGS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isReminderSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo cargar la configuración de recordatorios.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function putReminderSettings(
  input: UpdateReminderSettingsRequest,
): Promise<ReminderSettingsResponse> {
  const response = await fetchMutation(REMINDER_SETTINGS_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isReminderSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo guardar la configuración de recordatorios.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function getPaymentMethodSettings(): Promise<PaymentMethodSettingsResponse> {
  const response = await fetchMutation(PAYMENT_METHOD_SETTINGS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isPaymentMethodSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo cargar los métodos de pago.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function putPaymentMethodSettings(
  input: UpdatePaymentMethodSettingsRequest,
): Promise<PaymentMethodSettingsResponse> {
  const response = await fetchMutation(PAYMENT_METHOD_SETTINGS_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isPaymentMethodSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo guardar los métodos de pago.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function getExportSettings(): Promise<ExportSettingsResponse> {
  const response = await fetchMutation(EXPORT_SETTINGS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isExportSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo cargar la configuración de exportes.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function putExportSettings(
  input: UpdateExportSettingsRequest,
): Promise<ExportSettingsResponse> {
  const response = await fetchMutation(EXPORT_SETTINGS_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isExportSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo guardar la configuración de exportes.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function getQuoteRetentionSettings(): Promise<QuoteRetentionSettingsResponse> {
  const response = await fetchMutation(QUOTE_RETENTION_SETTINGS_ENDPOINT, {
    headers: { accept: "application/json" },
  });
  const body = await readJson(response);
  if (!response.ok || !isQuoteRetentionSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo cargar la retención de cotizaciones.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}

export async function putQuoteRetentionSettings(
  input: UpdateQuoteRetentionSettingsRequest,
): Promise<QuoteRetentionSettingsResponse> {
  const response = await fetchMutation(QUOTE_RETENTION_SETTINGS_ENDPOINT, {
    method: "PUT",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body = await readJson(response);
  if (!response.ok || !isQuoteRetentionSettingsResponse(body)) {
    throw new SettingsApiError(
      "No se pudo guardar la retención de cotizaciones.",
      response.status,
      readErrorCode(body),
    );
  }
  return body;
}
