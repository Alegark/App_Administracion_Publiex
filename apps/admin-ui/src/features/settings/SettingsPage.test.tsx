import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SettingsView, type SettingsSequenceForm, type SettingsValues } from "./SettingsPage";
import { SettingsApiError } from "./settings-api";
import { settleSequentially, settingsErrorMessage } from "./settings-state";

const sequences: readonly SettingsSequenceForm[] = [
  { documentType: "quote", prefix: "", nextValue: "1", padding: "5", revision: 1 },
  { documentType: "order", prefix: "", nextValue: "1", padding: "5", revision: 1 },
  { documentType: "receipt", prefix: "", nextValue: "1", padding: "5", revision: 1 },
];
const values: SettingsValues = {
  tradeName: "Publiex Maracaibo",
  legalName: "",
  taxId: "",
  phone: "",
  email: "",
  address: "",
  city: "Maracaibo",
  bankDetails: "",
  paymentDetails: "",
  taxEnabled: true,
  taxRatePercent: "16.00",
  defaultPaymentMethod: "",
  defaultDeliveryNote: "",
  defaultTerms: "",
  sequences,
  companyRevision: 1,
  documentsRevision: 1,
  backupEnabled: true,
  reminderOrderDays: "3",
  reminderQuoteDays: "3",
  reminderInactiveMonths: "6",
  emailAfterDoneEnabled: false,
  reminderRevision: 1,
  paymentMethods: [
    {
      code: "CASH_USD",
      label: "Efectivo USD",
      currency: "USD",
      isActive: true,
      displayOrder: "1",
      revision: 1,
    },
  ],
  paymentAccounts: [],
  defaultExportFolder: "",
  exportRevision: 1,
  quoteRetentionMonths: "3",
  quoteRetentionGraceDays: "30",
  quoteRetentionPaused: false,
  quoteRetentionRevision: 1,
  quoteRetentionEligibleCount: 0,
  quoteRetentionPendingPurgeCount: 0,
  quoteRetentionNextExecutionAt: "2026-09-15T00:00:00.000Z",
  quoteRetentionNextPurgeAt: null,
};
const noop = () => undefined;

describe("SettingsView", () => {
  it("muestra la configuración conectada y elimina opciones fuera de la arquitectura", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={values}
        saving={false}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );

    expect(html).toContain("Nombre comercial");
    expect(html).toContain("Razón social / nombre legal");
    expect(html).toContain("RIF o documento");
    expect(html).toContain("Dirección");
    expect(html).toContain("Datos bancarios");
    expect(html).toContain("Documentos");
    expect(html).toContain("IVA predeterminado");
    expect(html).toContain("Secuencia de cotizaciones");
    expect(html).toContain("Próximo número a emitir");
    expect(html).toContain("Si el último número externo fue 150, escribe 151.");
    expect(html).toContain("Backup automático diario");
    expect(html).toContain("la ejecución queda pendiente de configurar el servicio de backups");
    expect(html).toContain("Recordatorios");
    expect(html).toContain("Pedidos hechos sin entregar");
    expect(html).toContain("Cotizaciones abiertas");
    expect(html).toContain("Clientes inactivos");
    expect(html).toContain("Métodos de pago");
    expect(html).toContain("Solo se guarda el método, nunca cuentas ni credenciales");
    expect(html).toContain("Agregar método");
    expect(html).not.toContain("Cuentas y referencias visibles");
    expect(html).toContain("Exportes");
    expect(html).toContain("Carpeta sugerida para exportes");
    expect(html).toContain("Acceso y sesión");
    expect(html).toContain("/auth/logout");
    expect(html).toContain("No se envían correos desde esta pantalla");
    expect(html).toContain("Retención de cotizaciones cerradas");
    expect(html).toContain("El borrado final es irreversible");
    expect(html).toContain("Avisar con");
    expect(html).toContain("Eliminar después de");
    expect(html).toContain("Hay dos plazos");
    expect(html).toContain("Fecha efectiva más próxima");
    expect(html).toContain("Próxima ejecución");
    expect(html).toContain("Guardar cambios");
    expect(html).not.toContain("Servidor LAN");
    expect(html).not.toContain("Sincronización web");
    expect(html).not.toContain("Moneda principal");
  });

  it("bloquea prefijo y relleno después de emitir un documento", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={{
          ...values,
          sequences: sequences.map((sequence) =>
            sequence.documentType === "quote"
              ? { ...sequence, hasIssuedDocuments: true }
              : sequence,
          ),
        }}
        saving={false}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );
    const quoteCard = html.slice(html.indexOf("Secuencia de cotizaciones"));
    expect(quoteCard.match(/disabled=""/g)).toHaveLength(2);
    expect(quoteCard).toContain("Bloqueado porque ya existe un documento.");
  });

  it("explica que Nunca suspende pendientes y conserva su fecha", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={{
          ...values,
          quoteRetentionMonths: "never",
          quoteRetentionPaused: true,
          quoteRetentionPendingPurgeCount: 2,
          quoteRetentionNextPurgeAt: "2026-09-20T00:00:00.000Z",
        }}
        saving={false}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );
    expect(html).toContain("2 pendientes suspendidas");
    expect(html).toContain("Suspendida; fecha conservada");
    expect(html).toContain("no se marcan ni purgan cotizaciones");
  });

  it("expone estados de carga y error con una acción de reintento", () => {
    const loading = renderToStaticMarkup(
      <SettingsView
        status="loading"
        values={values}
        saving={false}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );
    const error = renderToStaticMarkup(
      <SettingsView
        status="error"
        values={values}
        saving={false}
        error="Tu sesión no está autorizada."
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );

    expect(loading).toContain("Cargando configuración");
    expect(error).toContain("Tu sesión no está autorizada.");
    expect(error).toContain("Reintentar");
  });

  it("traduce errores de autorización, conflicto y servicio para la vista", () => {
    expect(settingsErrorMessage(new SettingsApiError("unauthorized", 401), "load")).toMatch(
      /sesión no está autorizada/i,
    );
    expect(settingsErrorMessage(new SettingsApiError("conflict", 409), "save")).toMatch(
      /cambió antes de guardar/i,
    );
    expect(settingsErrorMessage(new SettingsApiError("unavailable", 503), "save")).toMatch(
      /no está disponible/i,
    );
    expect(settingsErrorMessage(new SettingsApiError("missing", 404), "load")).toMatch(
      /no se pudo cargar/i,
    );
  });

  it("mantiene referencias históricas fuera del editor de métodos de pago", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={{
          ...values,
          paymentAccounts: [
            {
              clientId: "account-1",
              id: "account-1",
              methodCode: "CASH_USD",
              label: "Caja principal",
              details: "Referencia visible",
              isActive: true,
              displayOrder: "0",
              revision: 1,
            },
          ],
        }}
        saving={false}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );

    expect(html).not.toContain("Caja principal");
    expect(html).not.toContain("Referencia visible");
    expect(html).not.toContain("Cuentas y referencias visibles");
    expect(html).toContain("Solo se guarda el método, nunca cuentas ni credenciales");
  });

  it("muestra moneda y retiro solo para un método nuevo sin exponer el código interno", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={{
          ...values,
          paymentMethods: [
            ...values.paymentMethods,
            {
              code: "CUSTOM_ZELLE",
              label: "Zelle",
              currency: "USD",
              isActive: true,
              displayOrder: "2",
              revision: 0,
            },
          ],
        }}
        saving={false}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );

    expect(html).toContain("Zelle");
    expect(html).toContain('aria-label="Quitar nuevo método Zelle"');
    expect(html).toContain("Moneda");
    expect(html).not.toContain("CUSTOM_ZELLE");
  });

  it("muestra la identidad de Access y el cierre de sesión sin crear sesiones propias", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={values}
        saving={false}
        session={{
          status: "authorized",
          user: {
            display_name: "owner@publiex.test",
            roles: ["owner_admin"],
            permissions: ["admin.access"],
          },
        }}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );

    expect(html).toContain("owner@publiex.test");
    expect(html).toContain("Sesión activa");
    expect(html).toContain("Rol: owner_admin");
    expect(html).toContain("Cambiar contraseña");
    expect(html).toContain("enlace de un solo uso");
    expect(html).toContain("Esta aplicación no guarda contraseñas ni tokens");
  });

  it("permite editar la retención solo en una sesión owner/admin", () => {
    const html = renderToStaticMarkup(
      <SettingsView
        status="ready"
        values={values}
        saving={false}
        session={{
          status: "authorized",
          user: { display_name: "owner", roles: ["owner_admin"], permissions: ["admin.access"] },
        }}
        onFieldChange={noop}
        onBackupChange={noop}
        onTaxEnabledChange={noop}
        onSequenceChange={noop}
        onReminderChange={noop}
        onEmailAfterDoneChange={noop}
        onPaymentMethodChange={noop}
        onPaymentMethodActiveChange={noop}
        onExportFolderChange={noop}
        onQuoteRetentionChange={noop}
        onQuoteRetentionGraceChange={noop}
        onRetry={noop}
        onSave={noop}
      />,
    );
    const retentionStart = html.indexOf("Retención de cotizaciones cerradas");
    const retentionEnd = html.indexOf("<section", retentionStart + 1);
    const retention = html.slice(retentionStart, retentionEnd > 0 ? retentionEnd : undefined);
    expect(retention).toContain('value="3"');
    expect(retention).not.toContain('disabled=""');
  });
});

describe("guardado de configuración", () => {
  it("ejecuta las mutaciones una por una para no competir por la escritura de Turso", async () => {
    let active = 0;
    let maximumActive = 0;
    const operations = Array.from({ length: 6 }, (_, index) => async () => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      await new Promise((resolve) => setTimeout(resolve, 0));
      active -= 1;
      return index;
    });

    const results = await settleSequentially(operations);

    expect(maximumActive).toBe(1);
    expect(results.map((result) => result.status)).toEqual(
      Array.from({ length: 6 }, () => "fulfilled"),
    );
    expect(results.map((result) => (result.status === "fulfilled" ? result.value : null))).toEqual([
      0, 1, 2, 3, 4, 5,
    ]);
  });
});
