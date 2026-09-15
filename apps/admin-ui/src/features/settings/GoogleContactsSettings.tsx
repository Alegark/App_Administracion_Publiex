import { useCallback, useEffect, useState } from "react";

import { GOOGLE_CONTACTS_SCOPE } from "@publiex/api-contract";
import { Button } from "@publiex/ui";
import { ExternalLink, RefreshCw, Unplug } from "lucide-react";

import {
  disconnectGoogleContacts,
  getGoogleContactsStatus,
  startGoogleContactsOAuth,
  type GoogleContactsSettingsApiError,
} from "./google-contacts-api";

import type { SettingsSession } from "./SettingsPage";

import "./settings.css";

interface GoogleContactsSettingsProps {
  readonly session?: SettingsSession;
}

type ConnectionState = "loading" | "ready" | "error";

function canManageGoogleContacts(session: SettingsSession | undefined): boolean {
  return (
    session?.status === "authorized" &&
    session.user !== null &&
    session.user.roles.includes("owner_admin") &&
    (session.user.permissions?.includes("customers.contacts.manage") ?? false)
  );
}

function statusLabel(status: string): string {
  switch (status) {
    case "ready":
      return "Conectado";
    case "reauthorization_required":
      return "Reautorización requerida";
    case "error":
      return "Error temporal";
    default:
      return "Desconectado";
  }
}

function dateLabel(value: string | null): string {
  if (!value) return "Aún no se ha sincronizado";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("es-VE");
}

export function GoogleContactsSettings({ session }: GoogleContactsSettingsProps) {
  const canManage = canManageGoogleContacts(session);
  const [state, setState] = useState<ConnectionState>(canManage ? "loading" : "ready");
  const [connection, setConnection] =
    useState<Awaited<ReturnType<typeof getGoogleContactsStatus>>>();
  const [busy, setBusy] = useState<"connect" | "disconnect" | "refresh" | null>(null);
  const [error, setError] = useState<string>();
  const [feedback, setFeedback] = useState<string>();

  const load = useCallback(async () => {
    if (!canManage) return;
    setState("loading");
    setError(undefined);
    try {
      setConnection(await getGoogleContactsStatus());
      setState("ready");
    } catch {
      setState("error");
      setError("No se pudo consultar el estado de Google Contacts.");
    }
  }, [canManage]);

  useEffect(() => {
    void load();
  }, [load]);

  const connect = async () => {
    setBusy("connect");
    setError(undefined);
    setFeedback(undefined);
    try {
      const response = await startGoogleContactsOAuth();
      window.location.assign(response.authorization_url);
    } catch (connectError) {
      const apiError = connectError as Partial<GoogleContactsSettingsApiError>;
      setError(
        apiError.status === 403
          ? "Solo el propietario puede conectar Google Contacts."
          : "No se pudo iniciar la conexión. Intenta de nuevo.",
      );
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (
      !window.confirm(
        "¿Desconectar Google Contacts? Los Clientes y vínculos existentes no se borrarán.",
      )
    )
      return;
    setBusy("disconnect");
    setError(undefined);
    setFeedback(undefined);
    try {
      await disconnectGoogleContacts();
      setConnection(undefined);
      setFeedback("Google Contacts quedó desconectado.");
    } catch {
      setError("No se pudo desconectar Google Contacts. Intenta de nuevo.");
    } finally {
      setBusy(null);
    }
  };

  if (!canManage) return null;

  return (
    <section
      className="page__panel google-contacts-settings"
      aria-labelledby="google-contacts-title"
    >
      <div className="page__panel-head">
        <div>
          <h2 id="google-contacts-title">Contactos de Google</h2>
          <p className="settings-section__hint settings-section__hint--left">
            Importación unidireccional para preparar Clientes; nunca escribe en Google.
          </p>
        </div>
        <span className={`settings-pill settings-pill--${connection?.status ?? "disconnected"}`}>
          {statusLabel(connection?.status ?? "disconnected")}
        </span>
      </div>

      {state === "loading" ? (
        <p className="settings-status" role="status" aria-live="polite">
          Consultando conexión…
        </p>
      ) : null}
      {state === "error" ? (
        <div className="settings-status settings-status--error" role="alert">
          <span>{error}</span>
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw size={16} aria-hidden="true" /> Reintentar
          </Button>
        </div>
      ) : null}
      {state === "ready" ? (
        <div className="google-contacts-settings__body">
          <div className="google-contacts-settings__facts">
            <span>
              <strong>Cuenta:</strong> {connection?.account_email_masked ?? "No conectada"}
            </span>
            <span>
              <strong>Alcance:</strong> solo lectura de contactos
            </span>
            <span>
              <strong>Origen:</strong>{" "}
              {connection?.source_group_resource_name
                ? "grupo comercial configurado"
                : "contactos permitidos de la cuenta"}
            </span>
            <span>
              <strong>Última sincronización:</strong>{" "}
              {dateLabel(connection?.last_success_at ?? null)}
            </span>
            <span>
              <strong>Próxima actualización:</strong>{" "}
              {dateLabel(connection?.next_eligible_at ?? null)}
            </span>
            <span>
              <strong>Intervalo:</strong> aproximadamente 12 h desde el último éxito
            </span>
          </div>
          <p className="settings-note settings-note--inline" role="note">
            People API no indica uso de WhatsApp. La disponibilidad queda desactivada hasta que el
            operador la seleccione en la revisión.
          </p>
          <div className="google-contacts-settings__actions">
            <Button onClick={() => void connect()} disabled={busy !== null}>
              <ExternalLink size={16} aria-hidden="true" />
              {connection?.status === "reauthorization_required"
                ? "Reautorizar"
                : "Conectar cuenta"}
            </Button>
            <Button
              variant="secondary"
              onClick={disconnect}
              disabled={busy !== null || !connection || connection.status === "disconnected"}
            >
              <Unplug size={16} aria-hidden="true" /> Desconectar
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void load()}
              disabled={busy !== null}
              aria-label="Actualizar estado"
            >
              <RefreshCw size={16} aria-hidden="true" />
            </Button>
          </div>
          {feedback ? (
            <p className="settings-status settings-status--success" role="status">
              {feedback}
            </p>
          ) : null}
          {error ? (
            <p className="settings-form__error" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
      <p className="google-contacts-settings__scope" role="note">
        Scope: {GOOGLE_CONTACTS_SCOPE}
      </p>
    </section>
  );
}
