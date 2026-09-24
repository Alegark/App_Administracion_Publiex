import { useCallback, useEffect, useMemo, useState } from "react";

import type {
  ConfirmGoogleContactProposal,
  GoogleContactProposal,
  GoogleContactsConnectionSnapshot,
} from "@publiex/api-contract";
import { Badge, Button, Input, Select, Tabs } from "@publiex/ui";
import { Check, RefreshCw, X } from "lucide-react";

import {
  confirmGoogleContactsProposals,
  getGoogleContactsImportStatus,
  GoogleContactsCustomerApiError,
  listGoogleContactsProposals,
  triggerGoogleContactsSync,
} from "./google-contacts-api";

import "./customers.css";

type ProposalCategory = "all" | "new" | "matches" | "conflicts" | "invalid" | "deleted";
type ProposalDecision = "pending" | "accept" | "reject";
type FieldResolution = "keep_customer" | "use_google";

interface ProposalDraft {
  readonly name: string;
  readonly type: "persona" | "empresa";
  readonly email: string;
  readonly chosenPhone: string | null;
  readonly whatsappAvailable: boolean;
  readonly whatsappReviewed: boolean;
  readonly decision: ProposalDecision;
  readonly fieldResolutions: Readonly<Record<string, FieldResolution>>;
}

const CATEGORY_TABS: readonly { readonly id: ProposalCategory; readonly label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "new", label: "Nuevos" },
  { id: "matches", label: "Coincidencias" },
  { id: "conflicts", label: "Conflictos" },
  { id: "invalid", label: "Inválidos" },
  { id: "deleted", label: "Eliminados en Google" },
];

const CATEGORY_LABELS: Record<ProposalCategory, string> = {
  all: "Todos",
  new: "Nuevos",
  matches: "Coincidencias",
  conflicts: "Conflictos",
  invalid: "Inválidos",
  deleted: "Eliminados en Google",
};

function proposalCategory(proposal: GoogleContactProposal): Exclude<ProposalCategory, "all"> {
  if (proposal.action === "mark_source_deleted") return "deleted";
  if (proposal.classification === "new") return "new";
  if (
    proposal.classification === "local_conflict" ||
    proposal.classification === "duplicate_source"
  )
    return "conflicts";
  if (proposal.classification === "invalid") return "invalid";
  return "matches";
}

function initialDraft(proposal: GoogleContactProposal): ProposalDraft {
  return {
    name: proposal.proposed_name ?? proposal.normalized_display_name ?? "",
    type: proposal.proposed_type,
    email: proposal.proposed_email ?? "",
    chosenPhone: proposal.proposed_phone,
    whatsappAvailable: false,
    whatsappReviewed: false,
    decision: "pending",
    fieldResolutions: {},
  };
}

function formatDate(value: string | null): string {
  if (!value) return "Aún no registrada";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString("es-VE");
}

function formatPhone(proposal: GoogleContactProposal): string {
  const valid = proposal.phones.find((phone) => phone.canonical_e164)?.canonical_e164;
  return valid ?? proposal.phones[0]?.source_value ?? "Sin teléfono";
}

function fieldLabel(field: string): string {
  switch (field) {
    case "name":
      return "nombre";
    case "phone":
      return "teléfono";
    case "email":
      return "correo";
    default:
      return field;
  }
}

function statusLabel(status: GoogleContactsConnectionSnapshot["status"]): string {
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

function isAcceptable(proposal: GoogleContactProposal): boolean {
  return proposal.classification !== "invalid" && proposal.action !== "ignore";
}

function isNewCustomerProposal(proposal: GoogleContactProposal): boolean {
  return proposal.action === "create_customer" && proposal.candidate_customer_id === null;
}

function isLinkOnlyProposal(proposal: GoogleContactProposal): boolean {
  return proposal.action === "link_customer";
}

function isValidEmail(value: string): boolean {
  return value.trim() === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function isResolved(proposal: GoogleContactProposal, draft: ProposalDraft | undefined): boolean {
  if (!draft || draft.decision === "pending") return false;
  if (draft.decision === "reject") return true;
  if (!isAcceptable(proposal)) return false;
  if (isLinkOnlyProposal(proposal)) {
    return proposal.conflicting_fields.every((field) => Boolean(draft.fieldResolutions[field]));
  }
  if (proposal.action !== "mark_source_deleted" && !draft.name.trim()) return false;
  if (!isValidEmail(draft.email)) return false;
  return proposal.conflicting_fields.every((field) => Boolean(draft.fieldResolutions[field]));
}

function toConfirmation(
  proposal: GoogleContactProposal,
  draft: ProposalDraft,
): ConfirmGoogleContactProposal {
  if (draft.decision === "reject") {
    return { proposal_id: proposal.id, decision: "reject" };
  }
  const base: ConfirmGoogleContactProposal = {
    proposal_id: proposal.id,
    decision: "accept",
    customer_id: proposal.candidate_customer_id ?? undefined,
    customer_revision: proposal.candidate_customer_revision ?? undefined,
    chosen_phone: draft.chosenPhone,
  };
  if (isLinkOnlyProposal(proposal)) return base;
  return {
    ...base,
    ...(isNewCustomerProposal(proposal) ? { customer_type: draft.type } : {}),
    normalized_name: draft.name.trim() || null,
    email: draft.email.trim() || null,
    ...(draft.whatsappReviewed ? { whatsapp_available: draft.whatsappAvailable } : {}),
    field_resolutions:
      Object.keys(draft.fieldResolutions).length > 0 ? draft.fieldResolutions : undefined,
  };
}

export function GoogleContactsImportPanel() {
  const [authorized, setAuthorized] = useState<boolean | undefined>();
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [connection, setConnection] = useState<GoogleContactsConnectionSnapshot>();
  const [proposals, setProposals] = useState<readonly GoogleContactProposal[]>([]);
  const [drafts, setDrafts] = useState<Readonly<Record<string, ProposalDraft>>>({});
  const [category, setCategory] = useState<ProposalCategory>("all");
  const [busy, setBusy] = useState<"sync" | "confirm" | null>(null);
  const [error, setError] = useState<string>();
  const [feedback, setFeedback] = useState<string>();

  const load = useCallback(async () => {
    if (typeof window === "undefined") return;
    setLoadState("loading");
    setError(undefined);
    try {
      const [status, page] = await Promise.all([
        getGoogleContactsImportStatus(),
        listGoogleContactsProposals({ decision: "pending", limit: 100 }),
      ]);
      setAuthorized(true);
      setConnection(status);
      setProposals(page.proposals);
      setDrafts((current) => {
        const next: Record<string, ProposalDraft> = {};
        for (const proposal of page.proposals) {
          next[proposal.id] = current[proposal.id] ?? initialDraft(proposal);
        }
        return next;
      });
      setLoadState("ready");
    } catch (loadError) {
      if (
        loadError instanceof GoogleContactsCustomerApiError &&
        (loadError.status === 401 || loadError.status === 403)
      ) {
        setAuthorized(false);
        return;
      }
      setAuthorized(true);
      setLoadState("error");
      setError("No se pudo cargar la bandeja de Google Contacts.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visibleProposals = useMemo(
    () =>
      category === "all"
        ? proposals
        : proposals.filter((proposal) => proposalCategory(proposal) === category),
    [category, proposals],
  );

  const categoryTabs = useMemo(
    () =>
      CATEGORY_TABS.map((tab) => ({
        ...tab,
        label:
          tab.id === "all"
            ? `${tab.label} (${proposals.length})`
            : `${tab.label} (${proposals.filter((proposal) => proposalCategory(proposal) === tab.id).length})`,
      })),
    [proposals],
  );

  const selectedProposals = proposals.filter(
    (proposal) => drafts[proposal.id]?.decision !== "pending",
  );
  const unresolvedSelected = selectedProposals.filter(
    (proposal) => !isResolved(proposal, drafts[proposal.id]),
  );
  const canConfirm = selectedProposals.length > 0 && unresolvedSelected.length === 0;

  function updateDraft(id: string, update: Partial<ProposalDraft>) {
    setDrafts((current) => {
      const draft = current[id];
      return draft ? { ...current, [id]: { ...draft, ...update } } : current;
    });
  }

  function setDecision(proposal: GoogleContactProposal, decision: ProposalDecision) {
    if (decision === "accept" && !isAcceptable(proposal)) return;
    updateDraft(proposal.id, { decision });
  }

  function setFieldResolution(
    proposal: GoogleContactProposal,
    field: string,
    value: FieldResolution,
  ) {
    const draft = drafts[proposal.id];
    if (!draft) return;
    updateDraft(proposal.id, {
      fieldResolutions: { ...draft.fieldResolutions, [field]: value },
    });
  }

  async function sync() {
    setBusy("sync");
    setError(undefined);
    setFeedback(undefined);
    try {
      const run = await triggerGoogleContactsSync();
      setFeedback(
        run.status === "no_changes"
          ? "Actualización completada: no hay cambios nuevos."
          : "Actualización completada. Revisa las propuestas antes de confirmar.",
      );
      await load();
    } catch (syncError) {
      const code = syncError instanceof GoogleContactsCustomerApiError ? syncError.code : undefined;
      setError(
        code === "SYNC_ALREADY_RUNNING"
          ? "Ya hay una actualización en curso. Espera a que termine."
          : "No se pudo actualizar Google Contacts. No se aplicó ningún Cliente.",
      );
    } finally {
      setBusy(null);
    }
  }

  async function confirm() {
    if (!canConfirm) return;
    setBusy("confirm");
    setError(undefined);
    setFeedback(undefined);
    try {
      const response = await confirmGoogleContactsProposals(
        selectedProposals.map((proposal) => toConfirmation(proposal, drafts[proposal.id]!)),
      );
      const { applied, rejected, conflicts, superseded } = response.result;
      setFeedback(
        `Revisión guardada: ${applied.length} aplicadas, ${rejected.length} rechazadas, ${
          conflicts.length + superseded.length
        } con conflicto o desactualizadas.`,
      );
      await load();
    } catch {
      setError(
        "No se pudo guardar la revisión. La selección permanece para reintentar sin perder cambios.",
      );
    } finally {
      setBusy(null);
    }
  }

  if (typeof window === "undefined" || authorized !== true) return null;

  return (
    <section
      className="page__panel google-contacts-import"
      aria-labelledby="google-contacts-import-title"
    >
      <div className="google-contacts-import__header">
        <div>
          <h2 id="google-contacts-import-title">Importar contactos de Google</h2>
          <p>
            Revisa cada propuesta antes de crear o actualizar un Cliente. Google Contacts nunca se
            modifica.
          </p>
        </div>
        <Badge tone={connection?.status === "ready" ? "success" : "neutral"}>
          {statusLabel(connection?.status ?? "disconnected")}
        </Badge>
      </div>

      {loadState === "loading" ? (
        <p className="google-contacts-import__status" role="status" aria-live="polite">
          Consultando propuestas…
        </p>
      ) : null}
      {loadState === "error" ? (
        <div
          className="google-contacts-import__status google-contacts-import__status--error"
          role="alert"
        >
          <span>{error ?? "No se pudo cargar la bandeja."}</span>
          <Button variant="secondary" onClick={() => void load()}>
            <RefreshCw size={16} aria-hidden="true" /> Reintentar
          </Button>
        </div>
      ) : null}

      {loadState === "ready" ? (
        <>
          <div className="google-contacts-import__facts">
            <span>
              <strong>Última sincronización correcta:</strong>{" "}
              {formatDate(connection?.last_success_at ?? null)}
            </span>
            <span>
              <strong>Próxima actualización:</strong>{" "}
              {formatDate(connection?.next_eligible_at ?? null)}
            </span>
            <span>
              <strong>Estado:</strong>{" "}
              {connection?.running_run_id
                ? "Sincronizando…"
                : proposals.length > 0
                  ? "Pendientes"
                  : "Listo sin cambios"}
            </span>
            <Badge tone={proposals.length > 0 ? "warning" : "neutral"}>
              {proposals.length} pendientes
            </Badge>
          </div>

          <div className="google-contacts-import__toolbar">
            <Button
              onClick={() => void sync()}
              disabled={
                busy !== null ||
                connection?.status !== "ready" ||
                Boolean(connection.running_run_id)
              }
            >
              <RefreshCw size={16} aria-hidden="true" />
              {busy === "sync" ? "Actualizando…" : "Actualizar contactos"}
            </Button>
            <span className="google-contacts-import__interval" role="note">
              Se vuelve elegible aproximadamente cada {connection?.sync_interval_hours ?? 12} h
              desde el último éxito.
            </span>
          </div>

          {error ? (
            <p
              className="google-contacts-import__message google-contacts-import__message--error"
              role="alert"
            >
              {error}
            </p>
          ) : null}
          {feedback ? (
            <p
              className="google-contacts-import__message google-contacts-import__message--success"
              role="status"
            >
              {feedback}
            </p>
          ) : null}

          <Tabs
            tabs={categoryTabs}
            value={category}
            onChange={(value) => setCategory(value as ProposalCategory)}
            aria-label="Categorías de propuestas de Google Contacts"
            className="google-contacts-import__tabs"
          />

          {selectedProposals.length > 0 && unresolvedSelected.length > 0 ? (
            <p className="google-contacts-import__message" role="status">
              Resuelve nombre, correo válido y conflictos de cada fila seleccionada antes de
              confirmar.
            </p>
          ) : null}

          <div className="google-contacts-import__review-toolbar">
            <span>
              {CATEGORY_LABELS[category]}: {visibleProposals.length}
            </span>
            <Button onClick={() => void confirm()} disabled={!canConfirm || busy !== null}>
              {busy === "confirm"
                ? "Guardando…"
                : `Confirmar selección (${selectedProposals.length})`}
            </Button>
          </div>

          {visibleProposals.length === 0 ? (
            <p className="google-contacts-import__empty" role="status">
              No hay propuestas en esta categoría.
            </p>
          ) : (
            <div className="google-contacts-import__proposals">
              {visibleProposals.map((proposal) => {
                const draft = drafts[proposal.id];
                const accepted = draft?.decision === "accept";
                const rejected = draft?.decision === "reject";
                const resolved = isResolved(proposal, draft);
                const validPhones = proposal.phones.filter((phone) => phone.canonical_e164);
                return (
                  <article key={proposal.id} className="google-contacts-proposal">
                    <div className="google-contacts-proposal__heading">
                      <div>
                        <span className="google-contacts-proposal__category">
                          {CATEGORY_LABELS[proposalCategory(proposal)]}
                        </span>
                        <h3>{proposal.source_display_name ?? "Sin nombre"}</h3>
                      </div>
                      <Badge
                        tone={resolved ? "success" : accepted || rejected ? "warning" : "neutral"}
                      >
                        {accepted ? "Seleccionada" : rejected ? "Se rechazará" : "Pendiente"}
                      </Badge>
                    </div>

                    <div className="google-contacts-proposal__source">
                      <span>
                        <strong>Origen:</strong> {proposal.source_display_name ?? "Sin nombre"} ·{" "}
                        {formatPhone(proposal)}
                        {proposal.source_email ? ` · ${proposal.source_email}` : ""}
                      </span>
                      <span>
                        <strong>Normalizado:</strong>{" "}
                        {proposal.normalized_display_name ?? "Sin nombre usable"}
                      </span>
                      <span>
                        <strong>Cliente candidato:</strong>{" "}
                        {proposal.candidate_customer_name ?? "Ninguno"}
                      </span>
                    </div>

                    {draft ? (
                      <div className="google-contacts-proposal__fields">
                        {isLinkOnlyProposal(proposal) ? (
                          <div className="google-contacts-proposal__preserved-field" role="note">
                            <span className="publiex-field__label">Nombre del Cliente</span>
                            <span>Se conserva el nombre del Cliente existente.</span>
                          </div>
                        ) : (
                          <Input
                            label="Nombre del Cliente"
                            value={draft.name}
                            disabled={rejected}
                            onChange={(event) =>
                              updateDraft(proposal.id, { name: event.target.value })
                            }
                          />
                        )}
                        {isNewCustomerProposal(proposal) ? (
                          <Select
                            label="Tipo"
                            value={draft.type}
                            disabled={rejected}
                            onChange={(event) =>
                              updateDraft(proposal.id, {
                                type: event.target.value === "empresa" ? "empresa" : "persona",
                              })
                            }
                          >
                            <option value="persona">Persona</option>
                            <option value="empresa">Empresa</option>
                          </Select>
                        ) : (
                          <div className="google-contacts-proposal__preserved-field" role="note">
                            <span className="publiex-field__label">Tipo de Cliente</span>
                            <span>Se conserva el tipo del Cliente existente.</span>
                          </div>
                        )}
                        {isLinkOnlyProposal(proposal) ? (
                          <div className="google-contacts-proposal__preserved-field" role="note">
                            <span className="publiex-field__label">Correo</span>
                            <span>Se conserva el correo del Cliente existente.</span>
                          </div>
                        ) : (
                          <Input
                            label="Correo"
                            type="email"
                            value={draft.email}
                            error={
                              isValidEmail(draft.email)
                                ? undefined
                                : "Escribe un correo válido o déjalo vacío."
                            }
                            disabled={rejected}
                            onChange={(event) =>
                              updateDraft(proposal.id, { email: event.target.value })
                            }
                          />
                        )}
                        <Select
                          label={
                            isLinkOnlyProposal(proposal)
                              ? "Teléfono para el vínculo"
                              : "Teléfono a guardar"
                          }
                          value={draft.chosenPhone ?? ""}
                          disabled={rejected || validPhones.length === 0}
                          onChange={(event) =>
                            updateDraft(proposal.id, { chosenPhone: event.target.value || null })
                          }
                        >
                          <option value="">Sin teléfono</option>
                          {validPhones.map((phone) => (
                            <option
                              key={`${proposal.id}-${phone.canonical_e164}`}
                              value={phone.canonical_e164 ?? ""}
                            >
                              {phone.canonical_e164} {phone.source_primary ? "(principal)" : ""}
                            </option>
                          ))}
                        </Select>
                      </div>
                    ) : null}

                    {proposal.conflicting_fields.length > 0 && draft ? (
                      <fieldset className="google-contacts-proposal__conflicts">
                        <legend>Resolución de conflicto</legend>
                        {proposal.conflicting_fields.map((field) => (
                          <div
                            key={`${proposal.id}-${field}`}
                            className="google-contacts-proposal__conflict-row"
                          >
                            <span>Campo en conflicto: {fieldLabel(field)}</span>
                            <div role="group" aria-label={`Resolución de ${fieldLabel(field)}`}>
                              <Button
                                size="sm"
                                variant={
                                  draft.fieldResolutions[field] === "keep_customer"
                                    ? "primary"
                                    : "secondary"
                                }
                                disabled={rejected}
                                onClick={() => setFieldResolution(proposal, field, "keep_customer")}
                              >
                                Conservar Cliente
                              </Button>
                              <Button
                                size="sm"
                                variant={
                                  draft.fieldResolutions[field] === "use_google"
                                    ? "primary"
                                    : "secondary"
                                }
                                disabled={rejected}
                                onClick={() => setFieldResolution(proposal, field, "use_google")}
                              >
                                Usar Google
                              </Button>
                            </div>
                          </div>
                        ))}
                      </fieldset>
                    ) : null}

                    {draft ? (
                      <div className="google-contacts-proposal__decision">
                        <label className="google-contacts-proposal__whatsapp">
                          <input
                            type="checkbox"
                            checked={draft.whatsappAvailable}
                            disabled={
                              rejected || !draft.chosenPhone || isLinkOnlyProposal(proposal)
                            }
                            onChange={(event) =>
                              updateDraft(proposal.id, {
                                whatsappAvailable: event.target.checked,
                                whatsappReviewed: true,
                              })
                            }
                          />
                          {isLinkOnlyProposal(proposal)
                            ? "Se conserva WhatsApp del Cliente existente"
                            : "Confirmo disponibilidad de WhatsApp para el teléfono elegido"}
                        </label>
                        <div className="google-contacts-proposal__actions">
                          <Button
                            size="sm"
                            onClick={() => setDecision(proposal, "accept")}
                            disabled={!isAcceptable(proposal) || rejected}
                          >
                            <Check size={15} aria-hidden="true" /> Usar propuesta
                          </Button>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setDecision(proposal, "reject")}
                            disabled={accepted}
                          >
                            <X size={15} aria-hidden="true" /> Rechazar
                          </Button>
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
