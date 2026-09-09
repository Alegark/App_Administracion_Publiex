import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Input, Select, Switch, Textarea } from "@publiex/ui";
import type {
  CompanyProfileResponse,
  DocumentSettingsResponse,
  DocumentType,
  ExportSettingsResponse,
  PaymentCurrency,
  PaymentMethodSettingsResponse,
  ReminderSettingsResponse,
  UpdateCompanyProfileRequest,
  UpdateDocumentSettingsRequest,
  UpdateExportSettingsRequest,
  UpdatePaymentMethodSettingsRequest,
  UpdateReminderSettingsRequest,
} from "@publiex/api-contract";
import { RefreshCw, Save } from "lucide-react";

import { rememberLogoutIntent } from "../../app/auth-navigation";
import {
  getCompanyProfile,
  getDocumentSettings,
  getExportSettings,
  getPaymentMethodSettings,
  getReminderSettings,
  getSetting,
  putCompanyProfile,
  putDocumentSettings,
  putExportSettings,
  putPaymentMethodSettings,
  putReminderSettings,
  putSetting,
  requestPasswordChange,
  SETTINGS_KEYS,
} from "./settings-api";
import { settleSequentially, settingsErrorMessage } from "./settings-state";
import "./settings.css";

const DEFAULT_COMPANY_NAME = "Publiex Maracaibo";
const DEFAULT_CITY = "Maracaibo";
const DEFAULT_BACKUP_ENABLED = true;
const DEFAULT_TAX_RATE = "16.00";

export type SettingsSequenceForm = {
  readonly documentType: DocumentType;
  readonly prefix: string;
  readonly nextValue: string;
  readonly padding: string;
  readonly revision: number;
};

export type SettingsValues = {
  readonly tradeName: string;
  readonly legalName: string;
  readonly taxId: string;
  readonly phone: string;
  readonly email: string;
  readonly address: string;
  readonly city: string;
  readonly bankDetails: string;
  readonly paymentDetails: string;
  readonly logoObjectKey?: string | null;
  readonly taxEnabled: boolean;
  readonly taxRatePercent: string;
  readonly defaultPaymentMethod: string;
  readonly defaultDeliveryNote: string;
  readonly defaultTerms: string;
  readonly sequences: readonly SettingsSequenceForm[];
  readonly companyRevision: number;
  readonly documentsRevision: number;
  readonly backupEnabled: boolean;
  readonly reminderOrderDays: string;
  readonly reminderQuoteDays: string;
  readonly reminderInactiveMonths: string;
  readonly emailAfterDoneEnabled: boolean;
  readonly reminderRevision: number;
  readonly paymentMethods: readonly SettingsPaymentMethodForm[];
  readonly paymentAccounts: readonly SettingsPaymentAccountForm[];
  readonly defaultExportFolder: string;
  readonly exportRevision: number;
};

export type SettingsPaymentMethodForm = {
  readonly code: string;
  readonly label: string;
  readonly currency: PaymentCurrency;
  readonly isActive: boolean;
  readonly displayOrder: string;
  readonly revision: number;
};

export type SettingsPaymentAccountForm = {
  readonly clientId: string;
  readonly id: string | null;
  readonly methodCode: string;
  readonly label: string;
  readonly details: string;
  readonly isActive: boolean;
  readonly displayOrder: string;
  readonly revision: number;
};

type SettingsTextField =
  | "tradeName"
  | "legalName"
  | "taxId"
  | "phone"
  | "email"
  | "address"
  | "city"
  | "bankDetails"
  | "paymentDetails"
  | "taxRatePercent"
  | "defaultPaymentMethod"
  | "defaultDeliveryNote"
  | "defaultTerms";

type SequenceField = "prefix" | "nextValue" | "padding";
type ReminderField = "reminderOrderDays" | "reminderQuoteDays" | "reminderInactiveMonths";
type PaymentMethodField = "label" | "displayOrder";
type PaymentAccountField = "methodCode" | "label" | "details" | "displayOrder";
type SettingsStatus = "loading" | "ready" | "error";

export type SettingsSessionStatus = "checking" | "authorized" | "unauthorized";
export type PasswordChangeStatus = "idle" | "pending" | "sent";

export type SettingsSession = {
  readonly status: SettingsSessionStatus;
  readonly user: {
    readonly display_name: string;
    readonly roles: readonly string[];
    readonly permissions?: readonly string[];
  } | null;
};

export interface SettingsPageProps {
  readonly session?: SettingsSession;
}

export interface SettingsViewProps {
  readonly status: SettingsStatus;
  readonly values: SettingsValues;
  readonly saving: boolean;
  readonly error?: string;
  readonly feedback?: string;
  readonly onFieldChange: (field: SettingsTextField, value: string) => void;
  readonly onBackupChange: (checked: boolean) => void;
  readonly onTaxEnabledChange: (checked: boolean) => void;
  readonly onSequenceChange: (
    documentType: DocumentType,
    field: SequenceField,
    value: string,
  ) => void;
  readonly onReminderChange: (field: ReminderField, value: string) => void;
  readonly onEmailAfterDoneChange: (checked: boolean) => void;
  readonly onPaymentMethodChange: (code: string, field: PaymentMethodField, value: string) => void;
  readonly onPaymentMethodActiveChange: (code: string, checked: boolean) => void;
  readonly onPaymentAccountChange: (
    clientId: string,
    field: PaymentAccountField,
    value: string,
  ) => void;
  readonly onPaymentAccountActiveChange: (clientId: string, checked: boolean) => void;
  readonly onAddPaymentAccount: () => void;
  readonly onExportFolderChange: (value: string) => void;
  readonly session?: SettingsSession;
  readonly passwordChangeStatus?: PasswordChangeStatus;
  readonly onRequestPasswordChange?: () => void;
  readonly onRetry: () => void;
  readonly onSave: () => void;
}

const sequenceLabels: Record<DocumentType, string> = {
  quote: "cotizaciones",
  order: "pedidos",
  receipt: "recibos",
};

export function SettingsView({
  status,
  values,
  saving,
  error,
  feedback,
  onFieldChange,
  onBackupChange,
  onTaxEnabledChange,
  onSequenceChange,
  onReminderChange,
  onEmailAfterDoneChange,
  onPaymentMethodChange,
  onPaymentMethodActiveChange,
  onPaymentAccountChange,
  onPaymentAccountActiveChange,
  onAddPaymentAccount,
  onExportFolderChange,
  session,
  passwordChangeStatus = "idle",
  onRequestPasswordChange,
  onRetry,
  onSave,
}: SettingsViewProps) {
  return (
    <div className="page settings-page">
      <header className="page__header settings-page__header">
        <div className="page__heading">
          <h1>Configuración</h1>
          <p>Empresa, documentos y preferencias de la aplicación</p>
        </div>
        <div className="page__actions settings-page__actions">
          <Button variant="secondary" onClick={onRetry} disabled={status === "loading" || saving}>
            <RefreshCw size={16} aria-hidden="true" />
            Actualizar
          </Button>
          <Button onClick={onSave} disabled={status !== "ready" || saving}>
            <Save size={16} aria-hidden="true" />
            {saving ? "Guardando…" : "Guardar cambios"}
          </Button>
        </div>
      </header>

      {feedback ? (
        <p className="settings-status settings-status--success" role="status" aria-live="polite">
          {feedback}
        </p>
      ) : null}

      {status === "loading" ? (
        <p className="settings-status" role="status" aria-live="polite">
          Cargando configuración…
        </p>
      ) : status === "error" ? (
        <div className="settings-status settings-status--error" role="alert">
          <p>{error ?? "No se pudo cargar la configuración."}</p>
          <Button variant="secondary" onClick={onRetry}>
            Reintentar
          </Button>
        </div>
      ) : (
        <form
          className="settings-form"
          onSubmit={(event) => {
            event.preventDefault();
            onSave();
          }}
        >
          <section className="page__panel">
            <div className="page__panel-head">
              <h2>Empresa</h2>
              <span className="settings-section__hint">
                Datos que se muestran en cotizaciones, pedidos y recibos
              </span>
            </div>
            <div className="settings-grid settings-grid--wide">
              <Input
                label="Nombre comercial"
                value={values.tradeName}
                autoComplete="organization"
                onChange={(event) => onFieldChange("tradeName", event.target.value)}
              />
              <Input
                label="Razón social / nombre legal"
                value={values.legalName}
                autoComplete="organization"
                onChange={(event) => onFieldChange("legalName", event.target.value)}
              />
              <Input
                label="RIF o documento"
                value={values.taxId}
                onChange={(event) => onFieldChange("taxId", event.target.value)}
              />
              <Input
                label="Teléfono"
                value={values.phone}
                type="tel"
                autoComplete="tel"
                onChange={(event) => onFieldChange("phone", event.target.value)}
              />
              <Input
                label="Correo"
                value={values.email}
                type="email"
                autoComplete="email"
                onChange={(event) => onFieldChange("email", event.target.value)}
              />
              <Input
                label="Ciudad"
                value={values.city}
                autoComplete="address-level2"
                onChange={(event) => onFieldChange("city", event.target.value)}
              />
              <Textarea
                className="settings-field--full"
                label="Dirección"
                value={values.address}
                autoComplete="street-address"
                rows={2}
                onChange={(event) => onFieldChange("address", event.target.value)}
              />
              <Textarea
                label="Datos bancarios"
                value={values.bankDetails}
                rows={3}
                onChange={(event) => onFieldChange("bankDetails", event.target.value)}
              />
              <Textarea
                label="Datos de pago"
                value={values.paymentDetails}
                rows={3}
                onChange={(event) => onFieldChange("paymentDetails", event.target.value)}
              />
            </div>
            <p className="settings-note settings-note--inline" role="note">
              <strong>Logo</strong>
              <span>
                La referencia del logo se conectará con Cloudflare R2 en el corte de archivos.
              </span>
            </p>
          </section>

          <section className="page__panel settings-advanced-section">
            <div className="page__panel-head">
              <h2>Recordatorios</h2>
              <span className="settings-section__hint">
                Umbrales para revisar trabajo pendiente; no envían mensajes automáticamente
              </span>
            </div>
            <div className="settings-grid settings-grid--three">
              <Input
                label="Pedidos hechos sin entregar (días)"
                type="number"
                min="1"
                max="3650"
                step="1"
                inputMode="numeric"
                value={values.reminderOrderDays}
                onChange={(event) => onReminderChange("reminderOrderDays", event.target.value)}
              />
              <Input
                label="Cotizaciones abiertas (días)"
                type="number"
                min="1"
                max="3650"
                step="1"
                inputMode="numeric"
                value={values.reminderQuoteDays}
                onChange={(event) => onReminderChange("reminderQuoteDays", event.target.value)}
              />
              <Input
                label="Clientes inactivos (meses)"
                type="number"
                min="1"
                max="120"
                step="1"
                inputMode="numeric"
                value={values.reminderInactiveMonths}
                onChange={(event) => onReminderChange("reminderInactiveMonths", event.target.value)}
              />
            </div>
            <div className="settings-list settings-list--document">
              <div className="settings-list__row">
                <div className="data-row__main">
                  <strong>Recordatorio de correo después de marcar un pedido como hecho</strong>
                  <span className="data-row__hint">
                    Solo guarda la preferencia. No se envían correos desde esta pantalla.
                  </span>
                </div>
                <Switch
                  checked={values.emailAfterDoneEnabled}
                  label="Recordatorio de correo después de marcar un pedido como hecho"
                  onCheckedChange={onEmailAfterDoneChange}
                />
              </div>
            </div>
          </section>

          <section className="page__panel settings-advanced-section">
            <div className="page__panel-head">
              <h2>Métodos de pago</h2>
              <span className="settings-section__hint">
                Activa, renombra y ordena los métodos disponibles en nuevos pagos
              </span>
            </div>
            <div className="settings-method-list">
              {values.paymentMethods.map((method) => (
                <div className="settings-method-row" key={method.code}>
                  <div className="settings-method-row__identity">
                    <Input
                      label={`Nombre de ${method.code}`}
                      value={method.label}
                      onChange={(event) =>
                        onPaymentMethodChange(method.code, "label", event.target.value)
                      }
                    />
                    <span className="settings-pill" aria-label={`Moneda ${method.currency}`}>
                      {method.currency === "VES" ? "Bs." : "USD"}
                    </span>
                  </div>
                  <Input
                    label="Orden"
                    type="number"
                    min="0"
                    step="1"
                    inputMode="numeric"
                    value={method.displayOrder}
                    onChange={(event) =>
                      onPaymentMethodChange(method.code, "displayOrder", event.target.value)
                    }
                  />
                  <Switch
                    checked={method.isActive}
                    label={`${method.label}: activo`}
                    onCheckedChange={(checked) => onPaymentMethodActiveChange(method.code, checked)}
                  />
                </div>
              ))}
            </div>
            <div className="settings-accounts__head">
              <div>
                <h3>Cuentas y referencias visibles</h3>
                <p>Datos informativos para el operador. No se guardan credenciales ni secretos.</p>
              </div>
              <Button variant="secondary" type="button" onClick={onAddPaymentAccount}>
                Agregar cuenta
              </Button>
            </div>
            {values.paymentAccounts.length === 0 ? (
              <p className="settings-empty">
                No hay cuentas configuradas. Puedes agregarlas cuando las necesites.
              </p>
            ) : (
              <div className="settings-account-list">
                {values.paymentAccounts.map((account) => (
                  <fieldset className="settings-account-card" key={account.clientId}>
                    <legend>{account.label || "Nueva cuenta"}</legend>
                    <div className="settings-grid settings-grid--three">
                      <Select
                        className="settings-account-method"
                        label="Método"
                        value={account.methodCode}
                        aria-label={`Método de ${account.label || "nueva cuenta"}`}
                        onChange={(event) =>
                          onPaymentAccountChange(account.clientId, "methodCode", event.target.value)
                        }
                      >
                        {values.paymentMethods.map((method) => (
                          <option key={method.code} value={method.code}>
                            {method.label}
                          </option>
                        ))}
                      </Select>
                      <Input
                        label="Nombre de la cuenta"
                        value={account.label}
                        onChange={(event) =>
                          onPaymentAccountChange(account.clientId, "label", event.target.value)
                        }
                      />
                      <Input
                        label="Orden"
                        type="number"
                        min="0"
                        step="1"
                        inputMode="numeric"
                        value={account.displayOrder}
                        onChange={(event) =>
                          onPaymentAccountChange(
                            account.clientId,
                            "displayOrder",
                            event.target.value,
                          )
                        }
                      />
                    </div>
                    <div className="settings-account-card__footer">
                      <Textarea
                        label="Detalle visible (banco, teléfono o referencia)"
                        value={account.details}
                        rows={2}
                        onChange={(event) =>
                          onPaymentAccountChange(account.clientId, "details", event.target.value)
                        }
                      />
                      <Switch
                        checked={account.isActive}
                        label={`${account.label || "Cuenta"}: activa`}
                        onCheckedChange={(checked) =>
                          onPaymentAccountActiveChange(account.clientId, checked)
                        }
                      />
                    </div>
                  </fieldset>
                ))}
              </div>
            )}
          </section>

          <section className="page__panel">
            <div className="page__panel-head">
              <h2>Exportes</h2>
              <span className="settings-section__hint">
                Preferencia de carpeta para los archivos que genera la aplicación
              </span>
            </div>
            <div className="settings-grid settings-grid--wide">
              <Input
                label="Carpeta sugerida para exportes"
                value={values.defaultExportFolder}
                placeholder="Dejar vacío para usar la carpeta del navegador"
                autoComplete="off"
                onChange={(event) => onExportFolderChange(event.target.value)}
              />
            </div>
            <p className="settings-note settings-note--inline" role="note">
              <strong>Ubicación de descarga</strong>
              <span>
                El navegador decide la ubicación final de cada descarga. Esta preferencia no accede
                al sistema de archivos ni cambia la carpeta del dispositivo.
              </span>
            </p>
          </section>

          <section className="page__panel settings-access-section">
            <div className="page__panel-head">
              <h2>Acceso y sesión</h2>
              <span className="settings-section__hint">
                La identidad y las sesiones se administran con Auth0
              </span>
            </div>
            <div className="settings-access-card">
              <div className="settings-access-card__identity">
                <span className="data-row__hint">Usuario actual</span>
                <strong>
                  {session?.status === "authorized" && session.user
                    ? session.user.display_name
                    : "Sesión no validada"}
                </strong>
                {session?.status === "authorized" && session.user?.roles.length ? (
                  <span className="data-row__hint">Rol: {session.user.roles.join(", ")}</span>
                ) : null}
              </div>
              <span
                className={`settings-access-status settings-access-status--${session?.status ?? "unauthorized"}`.trim()}
                role="status"
              >
                {session?.status === "authorized"
                  ? "Sesión activa"
                  : session?.status === "checking"
                    ? "Verificando sesión"
                    : "Sesión no validada"}
              </span>
              <a
                className="publiex-button publiex-button--secondary"
                href="/auth/logout"
                onClick={() => rememberLogoutIntent()}
              >
                Cerrar sesión
              </a>
              <Button
                variant="secondary"
                type="button"
                onClick={onRequestPasswordChange}
                disabled={
                  session?.status !== "authorized" ||
                  !onRequestPasswordChange ||
                  passwordChangeStatus === "pending"
                }
              >
                {passwordChangeStatus === "pending"
                  ? "Solicitando…"
                  : passwordChangeStatus === "sent"
                    ? "Enlace enviado"
                    : "Cambiar contraseña"}
              </Button>
            </div>
            <p className="settings-note settings-note--inline" role="note">
              <strong>Auth0</strong>
              <span>
                Esta aplicación no guarda contraseñas ni tokens. La recuperación y la identidad se
                administran mediante el proveedor de autenticación. Al solicitar un cambio,
                recibirás un enlace de un solo uso en tu correo.
              </span>
            </p>
          </section>

          <section className="page__panel">
            <div className="page__panel-head">
              <h2>Documentos</h2>
              <span className="settings-section__hint">
                Valores predeterminados y numeración segura por tipo de documento
              </span>
            </div>
            <div className="settings-list settings-list--document">
              <div className="settings-list__row">
                <div className="data-row__main">
                  <strong>IVA predeterminado</strong>
                  <span className="data-row__hint">
                    Se aplica a nuevos documentos; los históricos conservan su snapshot.
                  </span>
                </div>
                <Switch
                  checked={values.taxEnabled}
                  label="IVA predeterminado"
                  onCheckedChange={onTaxEnabledChange}
                />
              </div>
            </div>
            <div className="settings-grid settings-grid--three">
              <Input
                label="Tasa de IVA (%)"
                type="number"
                min="0"
                max="100"
                step="0.01"
                inputMode="decimal"
                value={values.taxRatePercent}
                onChange={(event) => onFieldChange("taxRatePercent", event.target.value)}
              />
              <Input
                label="Forma de pago predeterminada"
                value={values.defaultPaymentMethod}
                onChange={(event) => onFieldChange("defaultPaymentMethod", event.target.value)}
              />
            </div>
            <div className="settings-grid settings-grid--wide settings-grid--textareas">
              <Textarea
                label="Nota de entrega predeterminada"
                value={values.defaultDeliveryNote}
                rows={3}
                onChange={(event) => onFieldChange("defaultDeliveryNote", event.target.value)}
              />
              <Textarea
                label="Términos predeterminados"
                value={values.defaultTerms}
                rows={3}
                onChange={(event) => onFieldChange("defaultTerms", event.target.value)}
              />
            </div>
            <div className="settings-sequences">
              <div className="settings-sequences__head">
                <div>
                  <h3>Secuencias</h3>
                  <p>
                    El siguiente número nunca puede retroceder ni colisionar con un documento
                    existente.
                  </p>
                </div>
              </div>
              <div className="settings-sequences__grid">
                {values.sequences.map((sequence) => (
                  <fieldset className="settings-sequence-card" key={sequence.documentType}>
                    <legend>Secuencia de {sequenceLabels[sequence.documentType]}</legend>
                    <div className="settings-grid settings-grid--three">
                      <Input
                        label="Prefijo"
                        value={sequence.prefix}
                        onChange={(event) =>
                          onSequenceChange(sequence.documentType, "prefix", event.target.value)
                        }
                      />
                      <Input
                        label="Siguiente número"
                        type="number"
                        min="1"
                        step="1"
                        inputMode="numeric"
                        value={sequence.nextValue}
                        onChange={(event) =>
                          onSequenceChange(sequence.documentType, "nextValue", event.target.value)
                        }
                      />
                      <Input
                        label="Relleno"
                        type="number"
                        min="1"
                        max="12"
                        step="1"
                        inputMode="numeric"
                        value={sequence.padding}
                        onChange={(event) =>
                          onSequenceChange(sequence.documentType, "padding", event.target.value)
                        }
                      />
                    </div>
                  </fieldset>
                ))}
              </div>
            </div>
          </section>

          <section className="page__panel">
            <div className="page__panel-head">
              <h2>Preferencias</h2>
              <span className="settings-section__hint">Cambios guardados en la cuenta online</span>
            </div>
            <div className="settings-list">
              <div className="settings-list__row">
                <div className="data-row__main">
                  <strong>Backup automático diario</strong>
                  <span className="data-row__hint">
                    Solo guarda esta preferencia; la ejecución queda pendiente de configurar el
                    servicio de backups
                  </span>
                </div>
                <Switch
                  checked={values.backupEnabled}
                  label="Backup automático diario"
                  onCheckedChange={onBackupChange}
                />
              </div>
            </div>
          </section>

          <aside className="settings-note" role="note">
            <strong>Aplicación online</strong>
            <span>
              La V1 usa Turso Cloud, Auth0 y Cloudflare Workers. No se ofrecen servidor LAN ni
              sincronización local porque no forman parte de la arquitectura vigente.
            </span>
          </aside>

          {error ? (
            <p className="settings-form__error" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      )}
    </div>
  );
}

function parseBackupSetting(value: string | undefined): boolean {
  return value === "false" ? false : DEFAULT_BACKUP_ENABLED;
}

function makeDefaultSequences(): SettingsSequenceForm[] {
  return ["quote", "order", "receipt"].map((documentType) => ({
    documentType: documentType as DocumentType,
    prefix: "",
    nextValue: "1",
    padding: "5",
    revision: 1,
  }));
}

function defaultValues(): SettingsValues {
  return {
    tradeName: DEFAULT_COMPANY_NAME,
    legalName: "",
    taxId: "",
    phone: "",
    email: "",
    address: "",
    city: DEFAULT_CITY,
    bankDetails: "",
    paymentDetails: "",
    logoObjectKey: null,
    taxEnabled: true,
    taxRatePercent: DEFAULT_TAX_RATE,
    defaultPaymentMethod: "",
    defaultDeliveryNote: "",
    defaultTerms: "",
    sequences: makeDefaultSequences(),
    companyRevision: 1,
    documentsRevision: 1,
    backupEnabled: DEFAULT_BACKUP_ENABLED,
    reminderOrderDays: "3",
    reminderQuoteDays: "3",
    reminderInactiveMonths: "6",
    emailAfterDoneEnabled: false,
    reminderRevision: 1,
    paymentMethods: [],
    paymentAccounts: [],
    defaultExportFolder: "",
    exportRevision: 1,
  };
}

function percentToBasisPoints(value: string): number | undefined {
  const parsed = Number(value.replace(",", "."));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return undefined;
  const basisPoints = Math.round(parsed * 100);
  return Number.isSafeInteger(basisPoints) ? basisPoints : undefined;
}

function positiveInteger(value: string, maximum = Number.MAX_SAFE_INTEGER): number | undefined {
  if (!/^\d+$/u.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum ? parsed : undefined;
}

function nonNegativeInteger(value: string, maximum = Number.MAX_SAFE_INTEGER): number | undefined {
  if (!/^\d+$/u.test(value)) return undefined;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed <= maximum ? parsed : undefined;
}

function toCompanyRequest(values: SettingsValues): UpdateCompanyProfileRequest {
  return {
    legal_name: values.legalName,
    trade_name: values.tradeName,
    tax_id: values.taxId,
    phone: values.phone,
    email: values.email,
    address: values.address,
    city: values.city,
    bank_details: values.bankDetails,
    payment_details: values.paymentDetails,
    logo_object_key: values.logoObjectKey ?? null,
    revision: values.companyRevision,
  };
}

function toDocumentsRequest(values: SettingsValues): UpdateDocumentSettingsRequest | undefined {
  const taxRateBasisPoints = percentToBasisPoints(values.taxRatePercent);
  if (taxRateBasisPoints === undefined) return undefined;
  const sequences = values.sequences.map((sequence) => {
    const nextValue = positiveInteger(sequence.nextValue);
    const padding = positiveInteger(sequence.padding, 12);
    if (nextValue === undefined || padding === undefined) return undefined;
    return {
      document_type: sequence.documentType,
      prefix: sequence.prefix,
      next_value: nextValue,
      padding,
      revision: sequence.revision,
    };
  });
  if (sequences.some((sequence) => sequence === undefined)) return undefined;
  return {
    tax_enabled: values.taxEnabled,
    tax_rate_basis_points: taxRateBasisPoints,
    default_payment_method: values.defaultPaymentMethod,
    default_delivery_note: values.defaultDeliveryNote,
    default_terms: values.defaultTerms,
    revision: values.documentsRevision,
    sequences: sequences as NonNullable<(typeof sequences)[number]>[],
  };
}

function toReminderRequest(values: SettingsValues): UpdateReminderSettingsRequest | undefined {
  const orderDays = positiveInteger(values.reminderOrderDays, 3650);
  const quoteDays = positiveInteger(values.reminderQuoteDays, 3650);
  const inactiveMonths = positiveInteger(values.reminderInactiveMonths, 120);
  if (orderDays === undefined || quoteDays === undefined || inactiveMonths === undefined) {
    return undefined;
  }
  return {
    order_done_not_delivered_days: orderDays,
    quote_review_days: quoteDays,
    inactive_customer_months: inactiveMonths,
    email_after_done_enabled: values.emailAfterDoneEnabled,
    revision: values.reminderRevision,
  };
}

function toPaymentMethodSettingsRequest(
  values: SettingsValues,
): UpdatePaymentMethodSettingsRequest | undefined {
  const methods = values.paymentMethods.map((method) => {
    const displayOrder = nonNegativeInteger(method.displayOrder, Number.MAX_SAFE_INTEGER);
    if (displayOrder === undefined) return undefined;
    return {
      code: method.code,
      label: method.label,
      currency: method.currency,
      is_active: method.isActive,
      display_order: displayOrder,
      revision: method.revision,
    };
  });
  const accounts = values.paymentAccounts.map((account) => {
    const displayOrder = nonNegativeInteger(account.displayOrder, Number.MAX_SAFE_INTEGER);
    if (displayOrder === undefined) return undefined;
    return {
      id: account.id,
      method_code: account.methodCode,
      label: account.label,
      details: account.details,
      is_active: account.isActive,
      display_order: displayOrder,
      revision: account.revision,
    };
  });
  if (
    methods.some((method) => method === undefined) ||
    accounts.some((account) => account === undefined)
  ) {
    return undefined;
  }
  return {
    methods: methods as NonNullable<(typeof methods)[number]>[],
    accounts: accounts as NonNullable<(typeof accounts)[number]>[],
  };
}

function toExportSettingsRequest(values: SettingsValues): UpdateExportSettingsRequest | undefined {
  if (values.defaultExportFolder.length > 512) return undefined;
  return {
    default_folder: values.defaultExportFolder,
    revision: values.exportRevision,
  };
}

function valuesFromResponses(
  company: CompanyProfileResponse,
  documents: DocumentSettingsResponse,
  backup: string | undefined,
  reminders: ReminderSettingsResponse,
  paymentSettings: PaymentMethodSettingsResponse,
  exports: ExportSettingsResponse,
): SettingsValues {
  return {
    tradeName: company.trade_name,
    legalName: company.legal_name,
    taxId: company.tax_id,
    phone: company.phone,
    email: company.email,
    address: company.address,
    city: company.city,
    bankDetails: company.bank_details,
    paymentDetails: company.payment_details,
    logoObjectKey: company.logo_object_key,
    taxEnabled: documents.tax_enabled,
    taxRatePercent: (documents.tax_rate_basis_points / 100).toFixed(2),
    defaultPaymentMethod: documents.default_payment_method,
    defaultDeliveryNote: documents.default_delivery_note,
    defaultTerms: documents.default_terms,
    sequences: documents.sequences.map((sequence) => ({
      documentType: sequence.document_type,
      prefix: sequence.prefix,
      nextValue: String(sequence.next_value),
      padding: String(sequence.padding),
      revision: sequence.revision,
    })),
    companyRevision: company.revision,
    documentsRevision: documents.revision,
    backupEnabled: parseBackupSetting(backup),
    reminderOrderDays: String(reminders.order_done_not_delivered_days),
    reminderQuoteDays: String(reminders.quote_review_days),
    reminderInactiveMonths: String(reminders.inactive_customer_months),
    emailAfterDoneEnabled: reminders.email_after_done_enabled,
    reminderRevision: reminders.revision,
    paymentMethods: paymentSettings.methods.map((method) => ({
      code: method.code,
      label: method.label,
      currency: method.currency,
      isActive: method.is_active,
      displayOrder: String(method.display_order),
      revision: method.revision,
    })),
    paymentAccounts: paymentSettings.accounts.map((account) => ({
      clientId: account.id,
      id: account.id,
      methodCode: account.method_code,
      label: account.label,
      details: account.details,
      isActive: account.is_active,
      displayOrder: String(account.display_order),
      revision: account.revision,
    })),
    defaultExportFolder: exports.default_folder,
    exportRevision: exports.revision,
  };
}

export function SettingsPage({ session }: SettingsPageProps = {}) {
  const [status, setStatus] = useState<SettingsStatus>("loading");
  const [values, setValues] = useState<SettingsValues>(() => defaultValues());
  const [error, setError] = useState<string>();
  const [feedback, setFeedback] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [passwordChangeStatus, setPasswordChangeStatus] = useState<PasswordChangeStatus>("idle");
  const requestRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setStatus("loading");
    setError(undefined);
    setFeedback(undefined);

    try {
      const [company, documents, backup, reminders, paymentSettings, exports] = await Promise.all([
        getCompanyProfile(),
        getDocumentSettings(),
        getSetting(SETTINGS_KEYS.backupEnabled),
        getReminderSettings(),
        getPaymentMethodSettings(),
        getExportSettings(),
      ]);
      if (requestId !== requestRef.current) return;
      setValues(
        valuesFromResponses(company, documents, backup?.value, reminders, paymentSettings, exports),
      );
      setStatus("ready");
    } catch (loadError) {
      if (requestId !== requestRef.current) return;
      setStatus("error");
      setError(settingsErrorMessage(loadError, "load"));
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      requestRef.current += 1;
    };
  }, [load]);

  const changePassword = useCallback(async () => {
    setPasswordChangeStatus("pending");
    setError(undefined);
    try {
      await requestPasswordChange();
      setPasswordChangeStatus("sent");
    } catch {
      setPasswordChangeStatus("idle");
      setError("No se pudo iniciar el cambio de contraseña. Intenta de nuevo.");
    }
  }, []);

  const save = useCallback(async () => {
    if (!values.tradeName.trim()) {
      setError("El nombre comercial es obligatorio.");
      setFeedback(undefined);
      return;
    }
    const documentsRequest = toDocumentsRequest(values);
    if (!documentsRequest) {
      setError("Revisa la tasa de IVA y las secuencias numéricas antes de guardar.");
      setFeedback(undefined);
      return;
    }
    const reminderRequest = toReminderRequest(values);
    if (!reminderRequest) {
      setError("Revisa los días y meses de los recordatorios antes de guardar.");
      setFeedback(undefined);
      return;
    }
    const paymentSettingsRequest = toPaymentMethodSettingsRequest(values);
    if (!paymentSettingsRequest) {
      setError("Revisa el orden de los métodos y cuentas antes de guardar.");
      setFeedback(undefined);
      return;
    }
    const exportSettingsRequest = toExportSettingsRequest(values);
    if (!exportSettingsRequest) {
      setError("La carpeta sugerida para exportes no puede superar 512 caracteres.");
      setFeedback(undefined);
      return;
    }

    setSaving(true);
    setError(undefined);
    setFeedback(undefined);
    const results = await settleSequentially([
      () => putCompanyProfile(toCompanyRequest(values)),
      () => putDocumentSettings(documentsRequest),
      () => putSetting(SETTINGS_KEYS.backupEnabled, String(values.backupEnabled)),
      () => putReminderSettings(reminderRequest),
      () => putPaymentMethodSettings(paymentSettingsRequest),
      () => putExportSettings(exportSettingsRequest),
    ]);
    const company = results[0]?.status === "fulfilled" ? results[0].value : undefined;
    const documents = results[1]?.status === "fulfilled" ? results[1].value : undefined;
    const backup = results[2]?.status === "fulfilled" ? results[2].value : undefined;
    const reminders = results[3]?.status === "fulfilled" ? results[3].value : undefined;
    const paymentSettings = results[4]?.status === "fulfilled" ? results[4].value : undefined;
    const exports = results[5]?.status === "fulfilled" ? results[5].value : undefined;

    if (company && documents && reminders && paymentSettings && exports) {
      setValues(
        valuesFromResponses(
          company,
          documents,
          backup?.value ?? String(values.backupEnabled),
          reminders,
          paymentSettings,
          exports,
        ),
      );
    } else if (company || documents || backup || reminders || paymentSettings || exports) {
      setValues((current) => ({
        ...current,
        ...(company ? { tradeName: company.trade_name, companyRevision: company.revision } : {}),
        ...(documents
          ? {
              documentsRevision: documents.revision,
              sequences: documents.sequences.map((sequence) => ({
                documentType: sequence.document_type,
                prefix: sequence.prefix,
                nextValue: String(sequence.next_value),
                padding: String(sequence.padding),
                revision: sequence.revision,
              })),
            }
          : {}),
        ...(backup ? { backupEnabled: parseBackupSetting(backup.value) } : {}),
        ...(reminders
          ? {
              reminderOrderDays: String(reminders.order_done_not_delivered_days),
              reminderQuoteDays: String(reminders.quote_review_days),
              reminderInactiveMonths: String(reminders.inactive_customer_months),
              emailAfterDoneEnabled: reminders.email_after_done_enabled,
              reminderRevision: reminders.revision,
            }
          : {}),
        ...(paymentSettings
          ? {
              paymentMethods: paymentSettings.methods.map((method) => ({
                code: method.code,
                label: method.label,
                currency: method.currency,
                isActive: method.is_active,
                displayOrder: String(method.display_order),
                revision: method.revision,
              })),
              paymentAccounts: paymentSettings.accounts.map((account) => ({
                clientId: account.id,
                id: account.id,
                methodCode: account.method_code,
                label: account.label,
                details: account.details,
                isActive: account.is_active,
                displayOrder: String(account.display_order),
                revision: account.revision,
              })),
            }
          : {}),
        ...(exports
          ? { defaultExportFolder: exports.default_folder, exportRevision: exports.revision }
          : {}),
      }));
    }

    const rejected = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (rejected) {
      setError(settingsErrorMessage(rejected.reason, "save"));
      setFeedback(
        company || documents || backup || reminders || paymentSettings || exports
          ? "Algunos cambios se guardaron; revisa el mensaje y actualiza."
          : undefined,
      );
    } else {
      setFeedback("Cambios guardados correctamente.");
    }
    setSaving(false);
  }, [values]);

  return (
    <SettingsView
      status={status}
      values={values}
      saving={saving}
      error={error}
      feedback={feedback}
      onFieldChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
      onBackupChange={(backupEnabled) => setValues((current) => ({ ...current, backupEnabled }))}
      onTaxEnabledChange={(taxEnabled) => setValues((current) => ({ ...current, taxEnabled }))}
      onSequenceChange={(documentType, field, value) =>
        setValues((current) => ({
          ...current,
          sequences: current.sequences.map((sequence) =>
            sequence.documentType === documentType ? { ...sequence, [field]: value } : sequence,
          ),
        }))
      }
      onReminderChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
      onEmailAfterDoneChange={(emailAfterDoneEnabled) =>
        setValues((current) => ({ ...current, emailAfterDoneEnabled }))
      }
      onPaymentMethodChange={(code, field, value) =>
        setValues((current) => ({
          ...current,
          paymentMethods: current.paymentMethods.map((method) =>
            method.code === code ? { ...method, [field]: value } : method,
          ),
        }))
      }
      onPaymentMethodActiveChange={(code, isActive) =>
        setValues((current) => ({
          ...current,
          paymentMethods: current.paymentMethods.map((method) =>
            method.code === code ? { ...method, isActive } : method,
          ),
        }))
      }
      onPaymentAccountChange={(clientId, field, value) =>
        setValues((current) => ({
          ...current,
          paymentAccounts: current.paymentAccounts.map((account) =>
            account.clientId === clientId ? { ...account, [field]: value } : account,
          ),
        }))
      }
      onPaymentAccountActiveChange={(clientId, isActive) =>
        setValues((current) => ({
          ...current,
          paymentAccounts: current.paymentAccounts.map((account) =>
            account.clientId === clientId ? { ...account, isActive } : account,
          ),
        }))
      }
      onAddPaymentAccount={() =>
        setValues((current) => ({
          ...current,
          paymentAccounts: [
            ...current.paymentAccounts,
            {
              clientId: `draft-${crypto.randomUUID()}`,
              id: null,
              methodCode: current.paymentMethods[0]?.code ?? "",
              label: "",
              details: "",
              isActive: true,
              displayOrder: String(current.paymentAccounts.length + 1),
              revision: 0,
            },
          ],
        }))
      }
      onExportFolderChange={(defaultExportFolder) =>
        setValues((current) => ({ ...current, defaultExportFolder }))
      }
      session={session}
      passwordChangeStatus={passwordChangeStatus}
      onRequestPasswordChange={() => void changePassword()}
      onRetry={() => void load()}
      onSave={() => void save()}
    />
  );
}
