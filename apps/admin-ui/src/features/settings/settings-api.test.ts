import { afterEach, describe, expect, it, vi } from "vitest";

import {
  COMPANY_PROFILE_ENDPOINT,
  CONTROL_SETTINGS_ENDPOINT,
  DOCUMENT_SETTINGS_ENDPOINT,
  EXPORT_SETTINGS_ENDPOINT,
  PAYMENT_METHOD_SETTINGS_ENDPOINT,
  QUOTE_RETENTION_SETTINGS_ENDPOINT,
  REMINDER_SETTINGS_ENDPOINT,
} from "@publiex/api-contract";

import {
  AUTH0_PASSWORD_CHANGE_ENDPOINT,
  getCompanyProfile,
  getDocumentSettings,
  getExportSettings,
  getPaymentMethodSettings,
  getQuoteRetentionSettings,
  getReminderSettings,
  getSetting,
  putCompanyProfile,
  putDocumentSettings,
  putExportSettings,
  putPaymentMethodSettings,
  putQuoteRetentionSettings,
  putReminderSettings,
  putSetting,
  requestPasswordChange,
  SETTINGS_KEYS,
  SettingsApiError,
} from "./settings-api";

const response = {
  key: SETTINGS_KEYS.companyName,
  value: "Publiex Maracaibo",
  revision: 2,
  request_id: "request-1",
} as const;

const companyResponse = {
  legal_name: "Publiex Maracaibo, C.A.",
  trade_name: "Publiex Maracaibo",
  tax_id: "J-12345678-9",
  phone: "+58 424 123 4567",
  email: "hola@publiex.test",
  address: "Av. Principal",
  city: "Maracaibo",
  bank_details: "Banco de prueba",
  payment_details: "Transferencia",
  logo_object_key: null,
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
  request_id: "company-request",
} as const;

const documentResponse = {
  tax_enabled: true,
  tax_rate_basis_points: 1600,
  default_payment_method: "Transferencia",
  default_delivery_note: "Entrega estimada.",
  default_terms: "Valido por 15 dias.",
  revision: 1,
  sequences: [
    {
      document_type: "quote",
      prefix: "",
      next_value: 1,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
    },
    {
      document_type: "order",
      prefix: "",
      next_value: 1,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
    },
    {
      document_type: "receipt",
      prefix: "",
      next_value: 1,
      padding: 5,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
    },
  ],
  request_id: "documents-request",
} as const;

const reminderResponse = {
  order_done_not_delivered_days: 3,
  quote_review_days: 3,
  inactive_customer_months: 6,
  email_after_done_enabled: false,
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
  request_id: "reminders-request",
} as const;

const paymentMethodSettingsResponse = {
  methods: [
    {
      code: "CASH_USD",
      label: "Efectivo USD",
      currency: "USD",
      is_active: true,
      display_order: 1,
      revision: 1,
      updated_at: "2026-08-27T12:00:00.000Z",
    },
  ],
  accounts: [],
  request_id: "payment-settings-request",
} as const;

const exportSettingsResponse = {
  default_folder: "Descargas/Publiex",
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
  request_id: "exports-request",
} as const;

const quoteRetentionResponse = {
  retention_months: 3,
  grace_days: 30,
  retention_paused: false,
  pending_purge_count: 0,
  revision: 1,
  updated_at: "2026-09-14T12:00:00.000Z",
  eligible_count: 4,
  next_execution_at: "2026-09-15T00:00:00.000Z",
  next_purge_at: null,
  request_id: "retention-request",
} as const;

afterEach(() => vi.restoreAllMocks());

describe("settings api client", () => {
  it("solicita el cambio de contraseña sin enviar credenciales", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 202 }));

    await expect(requestPasswordChange()).resolves.toBeUndefined();
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(AUTH0_PASSWORD_CHANGE_ENDPOINT);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "POST",
      headers: { accept: "application/json" },
    });
  });

  it("carga una clave y valida que la respuesta corresponda a ella", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }));

    await expect(getSetting(SETTINGS_KEYS.companyName)).resolves.toEqual(response);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(`${CONTROL_SETTINGS_ENDPOINT}?key=company.name`);
    expect(init).toMatchObject({ headers: { accept: "application/json" } });
  });

  it("trata una clave inexistente como configuración ausente", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: { code: "NOT_FOUND" } }), { status: 404 }),
    );

    await expect(getSetting(SETTINGS_KEYS.backupEnabled)).resolves.toBeNull();
  });

  it.each([
    [401, "UNAUTHORIZED"],
    [409, "REVISION_CONFLICT"],
    [503, "SERVICE_UNAVAILABLE"],
  ])("expone errores HTTP %s con su código", async (status, code) => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ error: { code } }), { status }),
    );

    const result = getSetting(SETTINGS_KEYS.companyName);
    await expect(result).rejects.toBeInstanceOf(SettingsApiError);
    await expect(result).rejects.toMatchObject({ status, code });
  });

  it("rechaza una respuesta con otra clave aunque tenga forma valida", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ...response, key: SETTINGS_KEYS.backupEnabled }), {
        status: 200,
      }),
    );

    await expect(getSetting(SETTINGS_KEYS.companyName)).rejects.toThrow(/cargar/i);
  });

  it("guarda una clave con PUT y el cuerpo estricto", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }));

    await expect(putSetting(SETTINGS_KEYS.companyName, "Publiex Maracaibo")).resolves.toEqual(
      response,
    );
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toBe(CONTROL_SETTINGS_ENDPOINT);
    expect(init).toMatchObject({
      method: "PUT",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ key: SETTINGS_KEYS.companyName, value: "Publiex Maracaibo" }),
    });
  });

  it("carga y guarda recordatorios y métodos de pago en endpoints dedicados", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(reminderResponse), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(paymentMethodSettingsResponse), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify(reminderResponse), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify(paymentMethodSettingsResponse), { status: 200 }),
      );

    await expect(getReminderSettings()).resolves.toEqual(reminderResponse);
    await expect(getPaymentMethodSettings()).resolves.toEqual(paymentMethodSettingsResponse);
    const reminderInput = {
      order_done_not_delivered_days: 3,
      quote_review_days: 4,
      inactive_customer_months: 6,
      email_after_done_enabled: false,
      revision: 1,
    };
    const paymentInput = {
      methods: paymentMethodSettingsResponse.methods.map(
        ({ code, label, currency, is_active, display_order, revision }) => ({
          code,
          label,
          currency,
          is_active,
          display_order,
          revision,
        }),
      ),
      accounts: [],
    };
    await expect(putReminderSettings(reminderInput)).resolves.toEqual(reminderResponse);
    await expect(putPaymentMethodSettings(paymentInput)).resolves.toEqual(
      paymentMethodSettingsResponse,
    );
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(REMINDER_SETTINGS_ENDPOINT);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(PAYMENT_METHOD_SETTINGS_ENDPOINT);
    expect(fetchMock.mock.calls[2]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify(reminderInput),
    });
    expect(fetchMock.mock.calls[3]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify(paymentInput),
    });
  });

  it("carga y guarda la preferencia de exportes en su endpoint dedicado", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(exportSettingsResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(exportSettingsResponse), { status: 200 }));

    await expect(getExportSettings()).resolves.toEqual(exportSettingsResponse);
    const input = { default_folder: "Descargas/Publiex", revision: 1 };
    await expect(putExportSettings(input)).resolves.toEqual(exportSettingsResponse);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(EXPORT_SETTINGS_ENDPOINT);
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify(input),
    });
  });

  it("carga y guarda la política de retención con el cuerpo estricto", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(quoteRetentionResponse), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...quoteRetentionResponse,
            retention_months: null,
            revision: 2,
          }),
          { status: 200 },
        ),
      );

    await expect(getQuoteRetentionSettings()).resolves.toEqual(quoteRetentionResponse);
    const input = { retention_months: null, grace_days: 60, revision: 1 } as const;
    await expect(putQuoteRetentionSettings(input)).resolves.toMatchObject({
      retention_months: null,
      revision: 2,
    });
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(QUOTE_RETENTION_SETTINGS_ENDPOINT);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: { accept: "application/json" },
    });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "PUT",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify(input),
    });
  });

  it("rechaza una respuesta de retención con una clave desconocida", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ...quoteRetentionResponse, actor: "owner" }), { status: 200 }),
    );

    await expect(getQuoteRetentionSettings()).rejects.toThrow(/cargar/i);
  });

  it("rechaza una respuesta de guardado con otra clave", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(JSON.stringify({ ...response, key: SETTINGS_KEYS.backupEnabled }), {
        status: 200,
      }),
    );

    await expect(putSetting(SETTINGS_KEYS.companyName, "Publiex Maracaibo")).rejects.toThrow(
      /guardar/i,
    );
  });

  it("carga el perfil de empresa y los documentos desde sus endpoints", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(companyResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(documentResponse), { status: 200 }));

    await expect(getCompanyProfile()).resolves.toEqual(companyResponse);
    await expect(getDocumentSettings()).resolves.toEqual(documentResponse);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(COMPANY_PROFILE_ENDPOINT);
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(DOCUMENT_SETTINGS_ENDPOINT);
  });

  it("guarda empresa y documentos con PUT y sin metadatos de respuesta", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(new Response(JSON.stringify(companyResponse), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(documentResponse), { status: 200 }));
    const company = {
      legal_name: companyResponse.legal_name,
      trade_name: companyResponse.trade_name,
      tax_id: companyResponse.tax_id,
      phone: companyResponse.phone,
      email: companyResponse.email,
      address: companyResponse.address,
      city: companyResponse.city,
      bank_details: companyResponse.bank_details,
      payment_details: companyResponse.payment_details,
      logo_object_key: companyResponse.logo_object_key,
      revision: companyResponse.revision,
    };
    const documents = {
      tax_enabled: documentResponse.tax_enabled,
      tax_rate_basis_points: documentResponse.tax_rate_basis_points,
      default_payment_method: documentResponse.default_payment_method,
      default_delivery_note: documentResponse.default_delivery_note,
      default_terms: documentResponse.default_terms,
      revision: documentResponse.revision,
      sequences: documentResponse.sequences.map((sequence) => {
        const { document_type, prefix, next_value, padding, revision } = sequence;
        return { document_type, prefix, next_value, padding, revision };
      }),
    };
    const documentRequest = documents;

    await expect(putCompanyProfile(company)).resolves.toEqual(companyResponse);
    await expect(putDocumentSettings(documentRequest)).resolves.toEqual(documentResponse);
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify(company),
    });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: "PUT",
      body: JSON.stringify(documentRequest),
    });
  });
});
