import { useCallback, useEffect, useRef, useState } from "react";

import { Button, Input, Select, Switch, Textarea } from "@publiex/ui";
import {
  QUOTE_RETENTION_GRACE_OPTIONS,
  QUOTE_RETENTION_MONTH_OPTIONS,
} from "@publiex/api-contract";
import type {
  CompanyProfileResponse,
  DocumentSettingsResponse,
  DocumentType,
  ExportSettingsResponse,
  PaymentCurrency,
  PaymentMethodSettingsResponse,
  QuoteRetentionGraceDays,
  QuoteRetentionMonths,
  QuoteRetentionSettingsResponse,
  ReminderSettingsResponse,
  UpdateCompanyProfileRequest,
  UpdateDocumentSettingsRequest,
  UpdateExportSettingsRequest,
  UpdatePaymentMethodSettingsRequest,
  UpdateReminderSettingsRequest,
} from "@publiex/api-contract";
import { Plus, RefreshCw, Save, Trash2 } from "lucide-react";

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
  getQuoteRetentionSettings,
  putQuoteRetentionSettings,
  putReminderSettings,
  putSetting,
  requestPasswordChange,
  SETTINGS_KEYS,
} from "./settings-api";
import { settleSequentially, settingsErrorMessage } from "./settings-state";
import { GoogleContactsSettings } from "./GoogleContactsSettings";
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
  readonly hasIssuedDocuments?: boolean;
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
  readonly quoteRetentionMonths: string;
  readonly quoteRetentionGraceDays: string;
  readonly quoteRetentionPaused: boolean;
  readonly quoteRetentionRevision: number;
  readonly quoteRetentionEligibleCount: number;
  readonly quoteRetentionPendingPurgeCount: number;
  readonly quoteRetentionNextExecutionAt: string;
  readonly quoteRetentionNextPurgeAt: string | null;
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
  readonly onPaymentMethodCurrencyChange?: (code: string, currency: PaymentCurrency) => void;
  readonly onAddPaymentMethod?: () => void;
  readonly onRemovePaymentMethod?: (code: string) => void;
  readonly onExportFolderChange: (value: string) => void;
  readonly onQuoteRetentionChange?: (value: string) => void;
  readonly onQuoteRetentionGraceChange?: (value: string) => void;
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

function canManageQuoteRetention(session: SettingsSession | undefined): boolean {
  if (session?.status !== "authorized" || !session.user) return false;
  if (session.user.roles.includes("owner_admin")) {
    return true;
  }
  // Auth0 sessions intentionally do not invent directory roles. The Worker
  // accepts the authenticated Auth0 session as the admin boundary, so the UI
  // must keep the policy editable when that provider omits role metadata.
  return session.user.roles.length === 0 && (session.user.permissions?.length ?? 0) === 0;
}

function retentionMonthValue(months: QuoteRetentionMonths): string {
  return months === null ? "never" : String(months);
}

function retentionMonthsValue(value: string): QuoteRetentionMonths | undefined {
  if (value === "never") return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) &&
    (QUOTE_RETENTION_MONTH_OPTIONS as readonly number[]).includes(parsed)
    ? (parsed as QuoteRetentionMonths)
    : undefined;
}

function retentionGraceValue(days: QuoteRetentionGraceDays): string {
  return String(days);
}

function retentionGraceDaysValue(value: string): QuoteRetentionGraceDays | undefined {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) &&
    (QUOTE_RETENTION_GRACE_OPTIONS as readonly number[]).includes(parsed)
    ? (parsed as QuoteRetentionGraceDays)
    : undefined;
}

function retentionExecutionLabel(value: string): string {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;
  return date.toISOString().replace("T", " ").replace(".000Z", " UTC");
}

function retentionPurgeLabel(value: string | null, paused = false): string {
  if (paused) {
    return value
      ? `Suspendida; fecha conservada: ${retentionExecutionLabel(value)}`
      : "Suspendida; se conserva la fecha de cada pendiente";
  }
  if (!value) return "Se fija al marcar una cotización elegible";
  return retentionExecutionLabel(value);
}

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
  onPaymentMethodCurrencyChange = () => undefined,
  onAddPaymentMethod = () => undefined,
  onRemovePaymentMethod = () => undefined,
  onExportFolderChange,
  onQuoteRetentionChange = () => undefined,
  onQuoteRetentionGraceChange = () => undefined,
  session,
  passwordChangeStatus = "idle",
  onRequestPasswordChange,
  onRetry,
  onSave,
}: SettingsViewProps) {
  const canManageRetention = canManageQuoteRetention(session);
  const retentionSelection =
    retentionMonthsValue(values.quoteRetentionMonths) === undefined
      ? "3"
      : values.quoteRetentionMonths;
  const retentionPaused = retentionSelection === "never";
  const retentionGraceSelection =
    retentionGraceDaysValue(values.quoteRetentionGraceDays) === undefined
      ? "30"
      : values.quoteRetentionGraceDays;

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
              <div>
                <h2>Métodos de pago</h2>
                <span className="settings-section__hint">
                  Activa, renombra y ordena los métodos disponibles en nuevos pagos
                </span>
              </div>
              <Button variant="secondary" size="sm" type="button" onClick={onAddPaymentMethod}>
                <Plus size={15} aria-hidden="true" />
                Agregar método
              </Button>
            </div>
            <div className="settings-method-list">
              {values.paymentMethods.map((method) => (
                <div
                  className={`settings-method-row${method.revision === 0 ? " settings-method-row--draft" : ""}`}
                  key={method.code}
                >
                  <div className="settings-method-row__identity">
                    <Input
                      label="Nombre visible"
                      value={method.label}
                      onChange={(event) =>
                        onPaymentMethodChange(method.code, "label", event.target.value)
                      }
                    />
                    {method.revision === 0 ? (
                      <Select
                        label="Moneda"
                        value={method.currency}
                        onChange={(event) =>
                          onPaymentMethodCurrencyChange(
                            method.code,
                            event.target.value as PaymentCurrency,
                          )
                        }
                      >
                        <option value="USD">USD</option>
                        <option value="VES">Bs.</option>
                      </Select>
                    ) : (
                      <span className="settings-pill" aria-label={`Moneda ${method.currency}`}>
                        {method.currency === "VES" ? "Bs." : "USD"}
                      </span>
                    )}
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
                    label={method.isActive ? "Activo" : "Inactivo"}
                    onCheckedChange={(checked) => onPaymentMethodActiveChange(method.code, checked)}
                  />
                  {method.revision === 0 ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      type="button"
                      className="settings-method-remove"
                      aria-label={`Quitar nuevo método ${method.label || "sin nombre"}`}
                      onClick={() => onRemovePaymentMethod(method.code)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
            <div className="settings-payment-note" role="note">
              <strong>Solo se guarda el método, nunca cuentas ni credenciales</strong>
              <p>
                Crea un método con su nombre y moneda, o edita los existentes. Los métodos ya usados
                no se eliminan: desactívalos para conservar las referencias históricas de cada pago.
              </p>
            </div>
          </section>

          <section className="page__panel settings-retention-section">
            <div className="page__panel-head">
              <div>
                <h2>Retención de cotizaciones cerradas</h2>
                <span className="settings-section__hint">
                  Política administrativa para limpiar cotizaciones cerradas antiguas
                </span>
              </div>
            </div>
            <div className="settings-grid settings-grid--wide">
              <Select
                label="Eliminar después de"
                value={retentionSelection}
                disabled={!canManageRetention || saving}
                hint="Tiempo total desde el cierre. Solo el propietario puede cambiar esta política."
                onChange={(event) => onQuoteRetentionChange(event.target.value)}
              >
                {QUOTE_RETENTION_MONTH_OPTIONS.map((months) => (
                  <option value={String(months)} key={months}>
                    {months} {months === 1 ? "mes" : "meses"}
                  </option>
                ))}
                <option value="never">Nunca</option>
              </Select>
              <Select
                label="Avisar con"
                value={retentionGraceSelection}
                disabled={!canManageRetention || saving}
                hint="Aviso previo dentro del plazo total; se fija al marcar."
                onChange={(event) => onQuoteRetentionGraceChange(event.target.value)}
              >
                {QUOTE_RETENTION_GRACE_OPTIONS.map((days) => (
                  <option value={String(days)} key={days}>
                    {days} días
                  </option>
                ))}
              </Select>
              <div className="settings-retention-summary" role="status">
                <strong>
                  {retentionPaused
                    ? `${values.quoteRetentionPendingPurgeCount} pendientes suspendidas`
                    : `${values.quoteRetentionEligibleCount} cotizaciones cumplen el plazo`}
                </strong>
                <span>
                  Próxima ejecución: {retentionExecutionLabel(values.quoteRetentionNextExecutionAt)}
                </span>
                <span>
                  Fecha efectiva más próxima:{" "}
                  {retentionPurgeLabel(values.quoteRetentionNextPurgeAt, retentionPaused)}
                </span>
              </div>
            </div>
            <p className="settings-note settings-note--inline" role="note">
              <strong>El borrado final es irreversible</strong>
              <span>
                Hay dos plazos: «Eliminar después de» es el tiempo total contado desde closed_at y
                fija la fecha efectiva de borrado. «Avisar con» muestra el aviso antes de esa fecha;
                si supera el plazo, el aviso ocurre al cerrar. Cambiar la política solo afecta
                nuevas marcas; las pendientes conservan su fecha comunicada. Solo se procesan
                cotizaciones cerradas sin pedido vinculado; reabrirla antes de la purga la excluye.
                {retentionPaused
                  ? ` La política está en Nunca: no se marcan ni purgan cotizaciones; ${values.quoteRetentionPendingPurgeCount} pendientes conservan su fecha para cuando se reactive una política.`
                  : ""}
              </span>
            </p>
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
                    El próximo número a emitir nunca puede retroceder ni colisionar con un número
                    usado. Si el último número externo fue 150, escribe 151.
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
                        disabled={sequence.hasIssuedDocuments === true}
                        hint={
                          sequence.hasIssuedDocuments === true
                            ? "Bloqueado porque ya existe un documento."
                            : undefined
                        }
                        onChange={(event) =>
                          onSequenceChange(sequence.documentType, "prefix", event.target.value)
                        }
                      />
                      <Input
                        label="Próximo número a emitir"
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
                        disabled={sequence.hasIssuedDocuments === true}
                        hint={
                          sequence.hasIssuedDocuments === true
                            ? "Bloqueado porque ya existe un documento."
                            : undefined
                        }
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

          <GoogleContactsSettings session={session} />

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
    quoteRetentionMonths: "3",
    quoteRetentionGraceDays: "30",
    quoteRetentionPaused: false,
    quoteRetentionRevision: 1,
    quoteRetentionEligibleCount: 0,
    quoteRetentionPendingPurgeCount: 0,
    quoteRetentionNextExecutionAt: new Date().toISOString(),
    quoteRetentionNextPurgeAt: null,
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

function newPaymentMethodCode(methods: readonly SettingsPaymentMethodForm[]): string {
  const existing = new Set(methods.map((method) => method.code));
  let code = "";
  do {
    code = `CUSTOM_${crypto.randomUUID().replaceAll("-", "").slice(0, 24).toUpperCase()}`;
  } while (existing.has(code));
  return code;
}

function nextPaymentMethodOrder(methods: readonly SettingsPaymentMethodForm[]): string {
  const maximum = methods.reduce((currentMaximum, method) => {
    const value = Number(method.displayOrder);
    return Number.isSafeInteger(value) && value >= 0
      ? Math.max(currentMaximum, value)
      : currentMaximum;
  }, 0);
  return String(maximum + 1);
}

function toExportSettingsRequest(values: SettingsValues): UpdateExportSettingsRequest | undefined {
  if (values.defaultExportFolder.length > 512) return undefined;
  return {
    default_folder: values.defaultExportFolder,
    revision: values.exportRevision,
  };
}

function toQuoteRetentionRequest(values: SettingsValues):
  | {
      retention_months: QuoteRetentionMonths;
      grace_days: QuoteRetentionGraceDays;
      revision: number;
    }
  | undefined {
  const retentionMonths = retentionMonthsValue(values.quoteRetentionMonths);
  const graceDays = retentionGraceDaysValue(values.quoteRetentionGraceDays);
  if (retentionMonths === undefined || graceDays === undefined) return undefined;
  return {
    retention_months: retentionMonths,
    grace_days: graceDays,
    revision: values.quoteRetentionRevision,
  };
}

function valuesFromResponses(
  company: CompanyProfileResponse,
  documents: DocumentSettingsResponse,
  backup: string | undefined,
  reminders: ReminderSettingsResponse,
  paymentSettings: PaymentMethodSettingsResponse,
  exports: ExportSettingsResponse,
  quoteRetention: QuoteRetentionSettingsResponse,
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
      hasIssuedDocuments: sequence.has_issued_documents ?? false,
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
    quoteRetentionMonths: retentionMonthValue(quoteRetention.retention_months),
    quoteRetentionGraceDays: retentionGraceValue(quoteRetention.grace_days),
    quoteRetentionPaused: quoteRetention.retention_paused,
    quoteRetentionRevision: quoteRetention.revision,
    quoteRetentionEligibleCount: quoteRetention.eligible_count,
    quoteRetentionPendingPurgeCount: quoteRetention.pending_purge_count,
    quoteRetentionNextExecutionAt: quoteRetention.next_execution_at,
    quoteRetentionNextPurgeAt: quoteRetention.next_purge_at,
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
      const [company, documents, backup, reminders, paymentSettings, exports, quoteRetention] =
        await Promise.all([
          getCompanyProfile(),
          getDocumentSettings(),
          getSetting(SETTINGS_KEYS.backupEnabled),
          getReminderSettings(),
          getPaymentMethodSettings(),
          getExportSettings(),
          getQuoteRetentionSettings(),
        ]);
      if (requestId !== requestRef.current) return;
      setValues(
        valuesFromResponses(
          company,
          documents,
          backup?.value,
          reminders,
          paymentSettings,
          exports,
          quoteRetention,
        ),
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
      setError("Revisa el orden de los métodos antes de guardar.");
      setFeedback(undefined);
      return;
    }
    const exportSettingsRequest = toExportSettingsRequest(values);
    if (!exportSettingsRequest) {
      setError("La carpeta sugerida para exportes no puede superar 512 caracteres.");
      setFeedback(undefined);
      return;
    }
    const canManageRetention = canManageQuoteRetention(session);
    const quoteRetentionRequest = canManageRetention ? toQuoteRetentionRequest(values) : undefined;
    if (canManageRetention && !quoteRetentionRequest) {
      setError("Selecciona un periodo y una gracia válidos para la retención de cotizaciones.");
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
      () =>
        canManageRetention && quoteRetentionRequest
          ? putQuoteRetentionSettings(quoteRetentionRequest)
          : Promise.resolve(undefined),
    ]);
    const company = results[0]?.status === "fulfilled" ? results[0].value : undefined;
    const documents = results[1]?.status === "fulfilled" ? results[1].value : undefined;
    const backup = results[2]?.status === "fulfilled" ? results[2].value : undefined;
    const reminders = results[3]?.status === "fulfilled" ? results[3].value : undefined;
    const paymentSettings = results[4]?.status === "fulfilled" ? results[4].value : undefined;
    const exports = results[5]?.status === "fulfilled" ? results[5].value : undefined;
    const quoteRetention = results[6]?.status === "fulfilled" ? results[6].value : undefined;

    if (company && documents && reminders && paymentSettings && exports && quoteRetention) {
      setValues(
        valuesFromResponses(
          company,
          documents,
          backup?.value ?? String(values.backupEnabled),
          reminders,
          paymentSettings,
          exports,
          quoteRetention,
        ),
      );
    } else if (
      company ||
      documents ||
      backup ||
      reminders ||
      paymentSettings ||
      exports ||
      quoteRetention
    ) {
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
                hasIssuedDocuments: sequence.has_issued_documents ?? false,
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
        ...(quoteRetention
          ? {
              quoteRetentionMonths: retentionMonthValue(quoteRetention.retention_months),
              quoteRetentionGraceDays: retentionGraceValue(quoteRetention.grace_days),
              quoteRetentionPaused: quoteRetention.retention_paused,
              quoteRetentionRevision: quoteRetention.revision,
              quoteRetentionEligibleCount: quoteRetention.eligible_count,
              quoteRetentionPendingPurgeCount: quoteRetention.pending_purge_count,
              quoteRetentionNextExecutionAt: quoteRetention.next_execution_at,
              quoteRetentionNextPurgeAt: quoteRetention.next_purge_at,
            }
          : {}),
      }));
    }

    const rejected = results.find(
      (result): result is PromiseRejectedResult => result.status === "rejected",
    );
    if (rejected) {
      setError(settingsErrorMessage(rejected.reason, "save"));
      setFeedback(
        company || documents || backup || reminders || paymentSettings || exports || quoteRetention
          ? "Algunos cambios se guardaron; revisa el mensaje y actualiza."
          : undefined,
      );
    } else {
      setFeedback("Cambios guardados correctamente.");
    }
    setSaving(false);
  }, [session, values]);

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
      onPaymentMethodCurrencyChange={(code, currency) =>
        setValues((current) => ({
          ...current,
          paymentMethods: current.paymentMethods.map((method) =>
            method.code === code && method.revision === 0 ? { ...method, currency } : method,
          ),
        }))
      }
      onAddPaymentMethod={() =>
        setValues((current) => ({
          ...current,
          paymentMethods: [
            ...current.paymentMethods,
            {
              code: newPaymentMethodCode(current.paymentMethods),
              label: "Nuevo método",
              currency: "USD",
              isActive: true,
              displayOrder: nextPaymentMethodOrder(current.paymentMethods),
              revision: 0,
            },
          ],
        }))
      }
      onRemovePaymentMethod={(code) =>
        setValues((current) => ({
          ...current,
          paymentMethods: current.paymentMethods.filter(
            (method) => method.code !== code || method.revision !== 0,
          ),
        }))
      }
      onExportFolderChange={(defaultExportFolder) =>
        setValues((current) => ({ ...current, defaultExportFolder }))
      }
      onQuoteRetentionChange={(quoteRetentionMonths) =>
        setValues((current) => ({ ...current, quoteRetentionMonths }))
      }
      onQuoteRetentionGraceChange={(quoteRetentionGraceDays) =>
        setValues((current) => ({ ...current, quoteRetentionGraceDays }))
      }
      session={session}
      passwordChangeStatus={passwordChangeStatus}
      onRequestPasswordChange={() => void changePassword()}
      onRetry={() => void load()}
      onSave={() => void save()}
    />
  );
}
