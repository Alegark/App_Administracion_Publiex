import { describe, expect, it } from "vitest";

import {
  isPaymentMethodSettingsResponse,
  isReminderSettingsResponse,
  isUpdatePaymentMethodSettingsRequest,
  isUpdateReminderSettingsRequest,
  validateReminderSettingsRequest,
} from "./payment-settings-validators";

const reminder = {
  order_done_not_delivered_days: 3,
  quote_review_days: 3,
  inactive_customer_months: 6,
  email_after_done_enabled: false,
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
  request_id: "request-1",
};

const paymentSettings = {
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
  accounts: [
    {
      id: "account-1",
      method_code: "CASH_USD",
      label: "Caja principal",
      details: "Caja USD",
      is_active: true,
      display_order: 1,
      revision: 1,
      created_at: "2026-08-27T12:00:00.000Z",
      updated_at: "2026-08-27T12:00:00.000Z",
    },
  ],
  request_id: "request-2",
};

describe("SET-A3 contratos de configuración", () => {
  it("valida recordatorios y rechaza umbrales fuera de rango", () => {
    expect(isReminderSettingsResponse(reminder)).toBe(true);
    expect(
      isUpdateReminderSettingsRequest({
        order_done_not_delivered_days: 3,
        quote_review_days: 3,
        inactive_customer_months: 6,
        email_after_done_enabled: false,
        revision: 1,
      }),
    ).toBe(true);
    expect(
      validateReminderSettingsRequest({
        order_done_not_delivered_days: 0,
        quote_review_days: 3,
        inactive_customer_months: 6,
        email_after_done_enabled: false,
        revision: 1,
      }),
    ).toMatch(/recordatorio|dias|meses/i);
  });

  it("valida métodos con cuentas display-only y no acepta campos secretos", () => {
    expect(isPaymentMethodSettingsResponse(paymentSettings)).toBe(true);
    expect(
      isUpdatePaymentMethodSettingsRequest({
        methods: paymentSettings.methods.map(
          ({ code, label, currency, is_active, display_order, revision }) => ({
            code,
            label,
            currency,
            is_active,
            display_order,
            revision,
          }),
        ),
        accounts: paymentSettings.accounts.map(
          ({ id, method_code, label, details, is_active, display_order, revision }) => ({
            id,
            method_code,
            label,
            details,
            is_active,
            display_order,
            revision,
          }),
        ),
      }),
    ).toBe(true);
    expect(
      isPaymentMethodSettingsResponse({
        ...paymentSettings,
        accounts: [{ ...paymentSettings.accounts[0], secret: "no-persistir" }],
      }),
    ).toBe(false);
  });

  it("acepta un método nuevo con revisión cero y rechaza códigos inseguros", () => {
    const method = paymentSettings.methods[0];
    if (!method) throw new Error("falta método de prueba");
    const inputMethod = {
      code: method.code,
      label: method.label,
      currency: method.currency,
      is_active: method.is_active,
      display_order: method.display_order,
      revision: method.revision,
    };
    expect(
      isUpdatePaymentMethodSettingsRequest({
        methods: [
          inputMethod,
          {
            code: "CUSTOM_ZELLE",
            label: "Zelle",
            currency: "USD",
            is_active: true,
            display_order: 2,
            revision: 0,
          },
        ],
        accounts: [],
      }),
    ).toBe(true);
    expect(
      isUpdatePaymentMethodSettingsRequest({
        methods: [
          inputMethod,
          {
            code: "CUSTOM ZELLE",
            label: "Zelle",
            currency: "USD",
            is_active: true,
            display_order: 2,
            revision: 0,
          },
        ],
        accounts: [],
      }),
    ).toBe(false);
  });
});
