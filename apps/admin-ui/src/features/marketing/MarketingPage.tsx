import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  Customer,
  MarketingCampaign,
  MarketingCampaignRecipient,
  MarketingCampaignSelection,
  MarketingCampaignSummary,
} from "@publiex/api-contract";
import { Badge, Button, Checkbox, Input, Modal, SearchInput, Textarea } from "@publiex/ui";
import { MailPlus, RefreshCw, Save, Users } from "lucide-react";

import { getCustomer, listCustomers } from "../customers/customers-api";
import { customerDisplayName } from "../customers/useCustomers";
import {
  createMarketingCampaign,
  getMarketingCampaign,
  MarketingCampaignUpdateError,
  listMarketingCampaigns,
  updateMarketingCampaign,
} from "./marketing-api";
import {
  createEmptyMarketingDraft,
  createMarketingCampaignDetailCoordinator,
  createMarketingCustomerSearchCoordinator,
  draftToCreateInput,
  draftToPatchInput,
  filterMarketingCustomers,
  getMarketingDraftError,
  getUnresolvedMarketingSnapshots,
  mergeMarketingRecipientSnapshots,
  marketingCampaignToDraft,
  type MarketingCampaignDraft,
  type MarketingCampaignDetailCoordinator,
  type MarketingCustomerSearchCoordinator,
  type MarketingCustomerSearchState,
  type MarketingCustomersStatus,
  type MarketingListStatus,
} from "./marketing-state";
import "./marketing.css";

type MarketingEditorMode = "create" | "edit";

interface MarketingEditorTarget {
  mode: MarketingEditorMode;
  campaign: MarketingCampaign | null;
  snapshots: readonly MarketingCampaignRecipient[];
  loadingDetail: boolean;
  refreshingDetail?: boolean;
  detailError?: string;
}

export interface MarketingCampaignListProps {
  status: MarketingListStatus;
  campaigns: readonly MarketingCampaignSummary[];
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (id: string) => void;
}

export interface MarketingCampaignEditorProps {
  mode: MarketingEditorMode;
  draft: MarketingCampaignDraft;
  customers: readonly Customer[];
  snapshots?: readonly MarketingCampaignRecipient[];
  customerStatus: MarketingCustomersStatus;
  customerQuery: string;
  saving: boolean;
  error?: string;
  loadingDetail?: boolean;
  refreshingDetail?: boolean;
  onClose: () => void;
  onSave: () => void;
  onDraftChange: (field: "name" | "subject" | "message", value: string) => void;
  onSelectionChange: (selection: MarketingCampaignSelection) => void;
  onCustomerQueryChange: (value: string) => void;
  onCustomerToggle: (id: string) => void;
  onRetryCustomers: () => void;
}

function campaignDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-VE", { day: "numeric", month: "short" }).format(date);
}

function recipientLabel(count: number): string {
  return `${count} ${count === 1 ? "destinatario" : "destinatarios"}`;
}

function selectionLabel(selection: MarketingCampaignSelection): string {
  return selection === "all" ? "Todos" : "Selección manual";
}

export function MarketingCampaignList({
  status,
  campaigns,
  onRetry,
  onCreate,
  onEdit,
}: MarketingCampaignListProps) {
  return (
    <section className="page__panel marketing-list-panel" aria-label="Lista de campañas">
      <div className="marketing-list__head" aria-hidden="true">
        <span>Campaña</span>
        <span>Estado</span>
        <span>Destinatarios</span>
        <span>Actualización</span>
        <span>Acciones</span>
      </div>

      {status === "loading" ? (
        <div className="marketing-status" role="status" aria-live="polite">
          <RefreshCw size={18} aria-hidden="true" />
          <span>Cargando campañas…</span>
        </div>
      ) : status === "error" ? (
        <div className="marketing-status marketing-status--error" role="alert">
          <p>No se pudieron cargar las campañas.</p>
          <Button variant="secondary" onClick={onRetry}>
            Reintentar
          </Button>
        </div>
      ) : campaigns.length === 0 ? (
        <div className="marketing-empty" role="status">
          <span className="marketing-empty__icon" aria-hidden="true">
            <MailPlus size={22} />
          </span>
          <h2>Todavía no hay borradores</h2>
          <p>Crea una campaña para preparar un mensaje y sus destinatarios.</p>
          <Button onClick={onCreate}>Nueva campaña</Button>
        </div>
      ) : (
        <ul className="marketing-list" aria-live="polite">
          {campaigns.map((campaign) => (
            <li key={campaign.id} className="marketing-list__row">
              <div className="marketing-list__campaign">
                <strong>{campaign.name}</strong>
                <span>{campaign.subject}</span>
              </div>
              <div className="marketing-list__cell" data-label="Estado">
                <Badge tone="neutral">Borrador</Badge>
              </div>
              <div className="marketing-list__cell" data-label="Destinatarios">
                <strong>{recipientLabel(campaign.recipient_count)}</strong>
                <span>{selectionLabel(campaign.selection)}</span>
              </div>
              <div className="marketing-list__cell" data-label="Actualización">
                <span>{campaignDate(campaign.updated_at)}</span>
              </div>
              <div className="marketing-list__actions">
                <Button size="sm" variant="secondary" onClick={() => onEdit(campaign.id)}>
                  Editar
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function MarketingCampaignEditor({
  mode,
  draft,
  customers,
  snapshots = [],
  customerStatus,
  customerQuery,
  saving,
  error,
  loadingDetail = false,
  refreshingDetail = false,
  onClose,
  onSave,
  onDraftChange,
  onSelectionChange,
  onCustomerQueryChange,
  onCustomerToggle,
  onRetryCustomers,
}: MarketingCampaignEditorProps) {
  const title = mode === "create" ? "Nueva campaña" : "Editar borrador";
  const visibleCustomers = useMemo(
    () => filterMarketingCustomers(customers, customerQuery),
    [customers, customerQuery],
  );
  const unresolvedSnapshots = useMemo(
    () =>
      getUnresolvedMarketingSnapshots(
        snapshots,
        draft.customer_ids,
        customers.map((customer) => customer.id),
      ),
    [customers, draft.customer_ids, snapshots],
  );
  const selectedCount = draft.customer_ids.length;
  const validationError = getMarketingDraftError(draft);

  return (
    <Modal
      open
      onClose={saving ? () => undefined : onClose}
      title={title}
      className="marketing-editor-modal"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button
            onClick={onSave}
            disabled={saving || loadingDetail || refreshingDetail || Boolean(validationError)}
          >
            <Save size={16} aria-hidden="true" />
            {saving
              ? "Guardando…"
              : refreshingDetail
                ? "Actualizando revisión…"
                : "Guardar borrador"}
          </Button>
        </>
      }
    >
      {loadingDetail ? (
        <p className="marketing-editor__loading" role="status">
          Cargando borrador…
        </p>
      ) : (
        <div className="marketing-editor">
          <form
            className="marketing-editor__form"
            onSubmit={(event) => {
              event.preventDefault();
              onSave();
            }}
          >
            <div className="marketing-editor__intro">
              <Badge tone="neutral">Borrador</Badge>
              <p>Prepara el contenido y confirma los destinatarios antes de guardar.</p>
            </div>
            {error ? (
              <p className="marketing-editor__alert" role="alert" aria-live="assertive">
                {error}
              </p>
            ) : null}
            <Input
              id="marketing-name"
              label="Nombre de la campaña"
              value={draft.name}
              maxLength={160}
              autoFocus
              onChange={(event) => onDraftChange("name", event.target.value)}
              placeholder="Ej. Reactivación de clientes"
            />
            <Input
              id="marketing-subject"
              label="Asunto"
              value={draft.subject}
              maxLength={200}
              onChange={(event) => onDraftChange("subject", event.target.value)}
              placeholder="El asunto del correo"
            />
            <Textarea
              id="marketing-message"
              label="Mensaje"
              value={draft.message}
              maxLength={20_000}
              rows={8}
              onChange={(event) => onDraftChange("message", event.target.value)}
              placeholder="Escribe el contenido del correo"
            />

            <fieldset className="marketing-segmented">
              <legend>Destinatarios</legend>
              <div
                className="marketing-segmented__options"
                role="group"
                aria-label="Tipo de selección"
              >
                <button
                  type="button"
                  className={
                    draft.selection === "all"
                      ? "marketing-segmented__option marketing-segmented__option--active"
                      : "marketing-segmented__option"
                  }
                  aria-pressed={draft.selection === "all"}
                  onClick={() => onSelectionChange("all")}
                >
                  Todos
                </button>
                <button
                  type="button"
                  className={
                    draft.selection === "manual"
                      ? "marketing-segmented__option marketing-segmented__option--active"
                      : "marketing-segmented__option"
                  }
                  aria-pressed={draft.selection === "manual"}
                  onClick={() => onSelectionChange("manual")}
                >
                  Selección manual
                </button>
              </div>
              {draft.selection === "all" ? (
                <p className="marketing-segmented__hint">
                  El total se confirmará al guardar con la API.
                </p>
              ) : (
                <div className="marketing-picker">
                  <div className="marketing-picker__summary">
                    <span>
                      <Users size={16} aria-hidden="true" />
                      {`${selectedCount} ${selectedCount === 1 ? "seleccionado" : "seleccionados"}`}
                    </span>
                    <span>Solo clientes con correo válido</span>
                  </div>
                  {unresolvedSnapshots.length > 0 ? (
                    <ul
                      className="marketing-picker__snapshots"
                      aria-label="Seleccionados guardados"
                    >
                      {unresolvedSnapshots.map((snapshot) => (
                        <li key={snapshot.customer_id}>
                          <div>
                            <strong>{snapshot.name_snapshot}</strong>
                            <span>{snapshot.email_snapshot}</span>
                          </div>
                          <Button
                            size="sm"
                            variant="secondary"
                            aria-label={`Quitar ${snapshot.name_snapshot}`}
                            onClick={() => onCustomerToggle(snapshot.customer_id)}
                          >
                            Quitar
                          </Button>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {customerStatus === "loading" ? (
                    <p className="marketing-picker__status" role="status">
                      Cargando clientes con correo…
                    </p>
                  ) : customerStatus === "error" ? (
                    <div className="marketing-picker__status" role="alert">
                      <span>No se pudieron cargar los clientes.</span>
                      <Button size="sm" variant="secondary" onClick={onRetryCustomers}>
                        Reintentar
                      </Button>
                    </div>
                  ) : (
                    <>
                      <SearchInput
                        aria-label="Buscar clientes con correo"
                        placeholder="Buscar por nombre o correo"
                        value={customerQuery}
                        onChange={(event) => onCustomerQueryChange(event.target.value)}
                        onClear={() => onCustomerQueryChange("")}
                      />
                      {customerStatus === "idle" ? (
                        <p className="marketing-picker__status" role="status">
                          Busca por nombre o correo para añadir clientes.
                        </p>
                      ) : null}
                      {customerStatus === "ready" && visibleCustomers.length === 0 ? (
                        <p className="marketing-picker__status" role="status">
                          No hay clientes con correo que coincidan.
                        </p>
                      ) : customerStatus === "ready" ? (
                        <ul className="marketing-picker__list">
                          {visibleCustomers.map((customer) => (
                            <li key={customer.id}>
                              <Checkbox
                                label={customerDisplayName(customer)}
                                checked={draft.customer_ids.includes(customer.id)}
                                onChange={() => onCustomerToggle(customer.id)}
                              />
                              <span>{customer.email}</span>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </>
                  )}
                </div>
              )}
            </fieldset>
            {validationError ? (
              <p className="marketing-editor__validation" role="alert">
                {validationError}
              </p>
            ) : null}
          </form>

          <aside className="marketing-preview" aria-label="Previsualización del correo">
            <div className="marketing-preview__header">
              <span>Previsualización</span>
              <Badge tone="neutral">Borrador</Badge>
            </div>
            <div className="marketing-preview__mail">
              <span className="marketing-preview__label">Asunto</span>
              <strong>{draft.subject.trim() || "Sin asunto todavía"}</strong>
              <span className="marketing-preview__label">Mensaje</span>
              <p>{draft.message.trim() || "El mensaje aparecerá aquí."}</p>
            </div>
            <div className="marketing-preview__recipients">
              <span className="marketing-preview__label">Destinatarios</span>
              <strong>
                {draft.selection === "all"
                  ? "Se confirmarán al guardar"
                  : recipientLabel(selectedCount)}
              </strong>
              {draft.selection === "manual" && selectedCount > 0 ? (
                <ul>
                  {customers
                    .filter((customer) => draft.customer_ids.includes(customer.id))
                    .slice(0, 4)
                    .map((customer) => (
                      <li key={customer.id}>{customerDisplayName(customer)}</li>
                    ))}
                </ul>
              ) : null}
            </div>
          </aside>
        </div>
      )}
    </Modal>
  );
}

export function MarketingPage() {
  const [status, setStatus] = useState<MarketingListStatus>("loading");
  const [campaigns, setCampaigns] = useState<MarketingCampaignSummary[]>([]);
  const [editor, setEditor] = useState<MarketingEditorTarget | null>(null);
  const [draft, setDraft] = useState<MarketingCampaignDraft>(createEmptyMarketingDraft);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerStatus, setCustomerStatus] = useState<MarketingCustomersStatus>("idle");
  const [customerQuery, setCustomerQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | undefined>();
  const detailCoordinator = useRef<MarketingCampaignDetailCoordinator | null>(null);
  const customerSearchCoordinator = useRef<MarketingCustomerSearchCoordinator | null>(null);
  const customerSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  if (!detailCoordinator.current) {
    detailCoordinator.current = createMarketingCampaignDetailCoordinator(getMarketingCampaign);
  }
  if (!customerSearchCoordinator.current) {
    customerSearchCoordinator.current = createMarketingCustomerSearchCoordinator(
      listCustomers,
      getCustomer,
    );
  }

  const reload = useCallback(async () => {
    setStatus("loading");
    try {
      setCampaigns(await listMarketingCampaigns());
      setStatus("ready");
    } catch {
      setCampaigns([]);
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (draft.selection !== "manual") {
      if (customerSearchTimer.current !== undefined) {
        clearTimeout(customerSearchTimer.current);
        customerSearchTimer.current = undefined;
      }
      customerSearchCoordinator.current?.cancel();
      setCustomers([]);
      setCustomerStatus("idle");
    }
  }, [draft.selection]);

  useEffect(() => {
    return () => {
      if (customerSearchTimer.current !== undefined) clearTimeout(customerSearchTimer.current);
      detailCoordinator.current?.invalidate();
      customerSearchCoordinator.current?.cancel();
    };
  }, []);

  function publishCustomerState(state: MarketingCustomerSearchState) {
    setCustomers(state.customers);
    setCustomerStatus(state.status);
  }

  function searchCustomers(query: string) {
    if (customerSearchTimer.current !== undefined) clearTimeout(customerSearchTimer.current);
    customerSearchCoordinator.current?.cancel();
    const normalized = query.trim();
    if (!normalized) {
      setCustomers([]);
      setCustomerStatus("idle");
      return;
    }
    customerSearchTimer.current = setTimeout(() => {
      customerSearchTimer.current = undefined;
      void customerSearchCoordinator.current?.search(normalized, publishCustomerState);
    }, 300);
  }

  function openCreate() {
    detailCoordinator.current?.invalidate();
    customerSearchCoordinator.current?.cancel();
    if (customerSearchTimer.current !== undefined) clearTimeout(customerSearchTimer.current);
    setDraft(createEmptyMarketingDraft());
    setEditor({ mode: "create", campaign: null, snapshots: [], loadingDetail: false });
    setCustomerQuery("");
    setCustomerStatus("idle");
    setEditorError(undefined);
  }

  function openEdit(id: string) {
    detailCoordinator.current?.invalidate();
    customerSearchCoordinator.current?.cancel();
    if (customerSearchTimer.current !== undefined) clearTimeout(customerSearchTimer.current);
    setDraft(createEmptyMarketingDraft());
    setEditor({ mode: "edit", campaign: null, snapshots: [], loadingDetail: true });
    setCustomerQuery("");
    setCustomerStatus("idle");
    setEditorError(undefined);
    const coordinator = detailCoordinator.current;
    if (!coordinator) return;
    coordinator.load(
      id,
      (campaign) => {
        setDraft(marketingCampaignToDraft(campaign));
        setEditor({
          mode: "edit",
          campaign,
          snapshots: campaign.recipients,
          loadingDetail: false,
        });
      },
      () => {
        setEditor({
          mode: "edit",
          campaign: null,
          snapshots: [],
          loadingDetail: false,
          detailError: "No se pudo cargar el borrador. Cierra y vuelve a intentarlo.",
        });
      },
    );
  }

  function closeEditor() {
    if (saving) return;
    detailCoordinator.current?.invalidate();
    customerSearchCoordinator.current?.cancel();
    if (customerSearchTimer.current !== undefined) clearTimeout(customerSearchTimer.current);
    setEditor(null);
    setEditorError(undefined);
  }

  function updateDraft(field: "name" | "subject" | "message", value: string) {
    setDraft((current) => ({ ...current, [field]: value }));
    setEditorError(undefined);
  }

  function toggleCustomer(id: string) {
    setDraft((current) => ({
      ...current,
      customer_ids: current.customer_ids.includes(id)
        ? current.customer_ids.filter((customerId) => customerId !== id)
        : [...current.customer_ids, id],
    }));
    setEditorError(undefined);
  }

  function refreshEditorCampaign(id: string) {
    setEditor((current) =>
      current?.mode === "edit" && current.campaign?.id === id
        ? { ...current, refreshingDetail: true }
        : current,
    );
    detailCoordinator.current?.load(
      id,
      (campaign) => {
        setEditor((current) =>
          current?.mode === "edit" && current.campaign?.id === id
            ? {
                ...current,
                campaign,
                snapshots: mergeMarketingRecipientSnapshots(current.snapshots, campaign.recipients),
                refreshingDetail: false,
                detailError: undefined,
              }
            : current,
        );
      },
      () => {
        setEditor((current) =>
          current?.mode === "edit" && current.campaign?.id === id
            ? { ...current, refreshingDetail: false }
            : current,
        );
        setEditorError(
          "La campaña cambió en el servidor, pero no se pudo recuperar la revisión actual. Reintenta.",
        );
      },
    );
  }

  async function saveDraft() {
    if (
      !editor ||
      editor.loadingDetail ||
      editor.refreshingDetail ||
      saving ||
      (!editor.campaign && editor.mode === "edit")
    ) {
      return;
    }
    const validationError = getMarketingDraftError(draft);
    if (validationError) {
      setEditorError(validationError);
      return;
    }
    setSaving(true);
    setEditorError(undefined);
    try {
      if (editor.mode === "create") {
        await createMarketingCampaign(draftToCreateInput(draft));
      } else if (editor.campaign) {
        await updateMarketingCampaign(
          editor.campaign.id,
          editor.campaign.revision,
          draftToPatchInput(draft),
        );
      }
      setEditor(null);
      await reload();
    } catch (error) {
      if (
        error instanceof MarketingCampaignUpdateError &&
        (error.status === 409 || error.code === "REVISION_CONFLICT")
      ) {
        setEditorError(
          "La campaña cambió en el servidor. Recuperando la revisión actual; tus cambios se conservarán.",
        );
        if (editor.campaign) refreshEditorCampaign(editor.campaign.id);
        void reload();
      } else {
        setEditorError("No se pudo guardar el borrador. Revisa los datos e inténtalo de nuevo.");
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page">
      <header className="page__header">
        <div className="page__heading">
          <h1>Marketing</h1>
          <p>{status === "ready" ? `${campaigns.length} borradores` : "Campañas por correo"}</p>
        </div>
        <div className="page__actions">
          <Button onClick={openCreate}>
            <MailPlus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nueva campaña
          </Button>
        </div>
      </header>

      <MarketingCampaignList
        status={status}
        campaigns={campaigns}
        onRetry={() => void reload()}
        onCreate={openCreate}
        onEdit={openEdit}
      />

      {editor ? (
        <MarketingCampaignEditor
          mode={editor.mode}
          draft={draft}
          customers={customers}
          snapshots={editor.snapshots}
          customerStatus={customerStatus}
          customerQuery={customerQuery}
          saving={saving}
          error={editorError ?? editor.detailError}
          loadingDetail={editor.loadingDetail}
          refreshingDetail={editor.refreshingDetail}
          onClose={closeEditor}
          onSave={() => void saveDraft()}
          onDraftChange={updateDraft}
          onSelectionChange={(selection) => {
            setDraft((current) => ({ ...current, selection }));
            setEditorError(undefined);
          }}
          onCustomerQueryChange={(value) => {
            setCustomerQuery(value);
            searchCustomers(value);
          }}
          onCustomerToggle={toggleCustomer}
          onRetryCustomers={() => searchCustomers(customerQuery)}
        />
      ) : null}
    </div>
  );
}
