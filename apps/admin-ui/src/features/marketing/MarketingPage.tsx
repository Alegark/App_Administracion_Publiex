import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  Customer,
  MarketingAudienceFilter,
  MarketingAudienceQuery,
  MarketingAudienceResponse,
  MarketingAudienceSegment,
  MarketingCampaign,
  MarketingCampaignRecipient,
  MarketingCampaignSelection,
  MarketingCampaignSummary,
  MarketingEmailConsent,
  MarketingEmailConsentStatus,
  MarketingEmailDispatch,
  MarketingTemplate,
} from "@publiex/api-contract";
import { Badge, Button, Checkbox, Input, Modal, SearchInput, Textarea } from "@publiex/ui";
import { BarChart3, MailPlus, PauseCircle, RefreshCw, Save, Send, Users } from "lucide-react";

import { mutationErrorMessage } from "../../app/mutation-guard";
import { getCustomer, listCustomers } from "../customers/customers-api";
import { customerDisplayName } from "../customers/useCustomers";
import {
  createMarketingCampaign,
  getMarketingCampaign,
  getMarketingCampaignResults,
  dispatchMarketingCampaignEmail,
  MarketingCampaignUpdateError,
  listMarketingCampaigns,
  listMarketingAudience,
  listMarketingEmailConsents,
  prepareMarketingCampaignEmail,
  pauseMarketingCampaignEmail,
  updateMarketingEmailConsent,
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
import { MarketingTemplatesPanel } from "./MarketingTemplatesPanel";
import { MarketingCampaignResultsPanel } from "./MarketingCampaignResultsPanel";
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

interface MarketingDispatchTarget {
  readonly campaignId: string;
  readonly campaignName: string;
  readonly confirmedCount: number;
}

export interface MarketingCampaignListProps {
  status: MarketingListStatus;
  campaigns: readonly MarketingCampaignSummary[];
  onRetry: () => void;
  onCreate: () => void;
  onEdit: (id: string) => void;
  onResults?: (id: string) => void;
  onPrepare?: (id: string) => void;
  onDispatch?: (id: string, confirmedCount: number) => void;
  onPause?: (id: string) => void;
  dispatches?: Readonly<Record<string, MarketingEmailDispatch>>;
  preparedCounts?: Readonly<Record<string, number>>;
  preparingCampaignId?: string;
  dispatchingCampaignId?: string;
  pausingCampaignId?: string;
  resultsCampaignId?: string;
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
  consents?: Readonly<Record<string, MarketingEmailConsent>>;
  consentStatus?: "idle" | "loading" | "error" | "ready";
  consentSavingId?: string;
  consentError?: string;
  onConsentChange?: (customerId: string, status: MarketingEmailConsentStatus) => void;
  onPrepare?: () => void;
  preparing?: boolean;
  prepareMessage?: string;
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
  if (selection === "all") return "Todos";
  if (selection === "segment") return "Segmento";
  return "Selección manual";
}

function consentStatusLabel(status: MarketingEmailConsentStatus): string {
  if (status === "subscribed") return "Suscrito";
  if (status === "unsubscribed") return "No suscrito";
  return "Sin confirmar";
}

function consentStatusTone(status: MarketingEmailConsentStatus): "success" | "danger" | "neutral" {
  if (status === "subscribed") return "success";
  if (status === "unsubscribed") return "danger";
  return "neutral";
}

const AUDIENCE_SEGMENTS: readonly {
  readonly value: MarketingAudienceSegment;
  readonly label: string;
}[] = [
  { value: "all", label: "Todos" },
  { value: "inactive_3m", label: "3 meses" },
  { value: "inactive_6m", label: "6 meses" },
  { value: "inactive_12m", label: "1 año" },
  { value: "inactive_custom", label: "Personalizado" },
];

type AudiencePreviewStatus = "loading" | "ready" | "error";

export interface MarketingAudiencePreviewProps {
  readonly load?: (query: MarketingAudienceQuery) => Promise<MarketingAudienceResponse>;
  readonly onUse?: (filter: MarketingAudienceFilter) => void;
}

function parseAudienceMoney(value: string): number | undefined {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return 0;
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized)) return undefined;
  const [whole = "0", fraction = ""] = normalized.split(".");
  const minor = Number(`${whole}${fraction.padEnd(2, "0")}`);
  return Number.isSafeInteger(minor) && minor <= 1_000_000_000_000 ? minor : undefined;
}

function parseAudienceInteger(value: string, max: number): number | undefined {
  const normalized = value.trim();
  if (normalized === "") return 0;
  if (!/^\d+$/.test(normalized)) return undefined;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed <= max ? parsed : undefined;
}

function audienceMoney(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100);
}

function audienceDate(value: string | null): string {
  if (!value) return "Sin compras";
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return "Sin fecha";
  return new Intl.DateTimeFormat("es-VE", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function audienceFilterDescription(filter: MarketingAudienceFilter): string {
  const parts: string[] = [];
  if (filter.segment === "inactive_3m") parts.push("sin comprar 3 meses");
  if (filter.segment === "inactive_6m") parts.push("sin comprar 6 meses");
  if (filter.segment === "inactive_12m") parts.push("sin comprar 1 año");
  if (filter.segment === "inactive_custom") {
    parts.push(`sin comprar ${filter.inactive_days} días`);
  }
  if (filter.min_spend_minor > 0) {
    parts.push(`gasto desde ${audienceMoney(filter.min_spend_minor)}`);
  }
  if (filter.min_orders > 0) {
    parts.push(`${filter.min_orders} ${filter.min_orders === 1 ? "pedido" : "pedidos"} mínimo`);
  }
  return parts.length > 0 ? parts.join(" · ") : "todos los clientes con correo válido";
}

export function MarketingAudiencePreview({
  load = listMarketingAudience,
  onUse,
}: MarketingAudiencePreviewProps) {
  const [query, setQuery] = useState<MarketingAudienceQuery>({
    segment: "all",
    inactive_days: null,
    min_spend_minor: 0,
    min_orders: 0,
    limit: 50,
    offset: 0,
  });
  const [spendInput, setSpendInput] = useState("");
  const [ordersInput, setOrdersInput] = useState("");
  const [customDaysInput, setCustomDaysInput] = useState("90");
  const [status, setStatus] = useState<AudiencePreviewStatus>("loading");
  const [result, setResult] = useState<MarketingAudienceResponse | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [filterError, setFilterError] = useState<string | undefined>();

  const reload = useCallback(async () => {
    setStatus("loading");
    setError(undefined);
    try {
      setResult(await load(query));
      setStatus("ready");
    } catch {
      setResult(null);
      setStatus("error");
      setError("No se pudo calcular la audiencia.");
    }
  }, [load, query]);

  useEffect(() => {
    void reload();
  }, [reload]);

  function applyFilters() {
    const minSpend = parseAudienceMoney(spendInput);
    const minOrders = parseAudienceInteger(ordersInput, 1_000_000);
    const customDays = parseAudienceInteger(customDaysInput, 3650);
    if (minSpend === undefined) {
      setFilterError("El gasto mínimo debe tener hasta dos decimales.");
      return;
    }
    if (minOrders === undefined) {
      setFilterError("La cantidad de pedidos debe ser un número entero.");
      return;
    }
    if (query.segment === "inactive_custom" && (customDays === undefined || customDays < 1)) {
      setFilterError("La inactividad personalizada debe ser de 1 a 3650 días.");
      return;
    }
    setFilterError(undefined);
    setQuery((current) => ({
      ...current,
      inactive_days: current.segment === "inactive_custom" ? (customDays ?? 90) : null,
      min_spend_minor: minSpend,
      min_orders: minOrders,
      offset: 0,
    }));
  }

  function selectSegment(segment: MarketingAudienceSegment) {
    setFilterError(undefined);
    setQuery((current) => ({
      ...current,
      segment,
      inactive_days: segment === "inactive_custom" ? (current.inactive_days ?? 90) : null,
      offset: 0,
    }));
  }

  function resetFilters() {
    setSpendInput("");
    setOrdersInput("");
    setCustomDaysInput("90");
    setFilterError(undefined);
    setQuery({
      segment: "all",
      inactive_days: null,
      min_spend_minor: 0,
      min_orders: 0,
      limit: 50,
      offset: 0,
    });
  }

  const rows = result?.audience ?? [];
  return (
    <section className="page__panel marketing-audience" aria-labelledby="marketing-audience-title">
      <div className="marketing-audience__header">
        <div>
          <h2 id="marketing-audience-title">Vista previa de audiencia</h2>
          <p>Consulta una audiencia antes de asociarla a una campaña.</p>
        </div>
        <div className="marketing-audience__header-actions">
          {result ? (
            <Badge tone="info">
              {result.total} {result.total === 1 ? "cliente" : "clientes"}
            </Badge>
          ) : null}
          {onUse ? (
            <Button
              size="sm"
              variant="secondary"
              disabled={status !== "ready" || !result}
              onClick={() =>
                onUse({
                  segment: query.segment,
                  inactive_days: query.inactive_days,
                  min_spend_minor: query.min_spend_minor,
                  min_orders: query.min_orders,
                })
              }
            >
              Usar en campaña
            </Button>
          ) : null}
        </div>
      </div>

      <div className="marketing-audience__filters">
        <fieldset className="marketing-audience__segments">
          <legend>Segmento de inactividad</legend>
          <div role="group" aria-label="Segmento de inactividad">
            {AUDIENCE_SEGMENTS.map((option) => (
              <button
                key={option.value}
                type="button"
                className={
                  query.segment === option.value
                    ? "marketing-audience__segment marketing-audience__segment--active"
                    : "marketing-audience__segment"
                }
                aria-pressed={query.segment === option.value}
                onClick={() => selectSegment(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="marketing-audience__numbers">
          {query.segment === "inactive_custom" ? (
            <Input
              id="marketing-audience-inactive-days"
              label="Días sin comprar"
              type="number"
              min="1"
              max="3650"
              step="1"
              inputMode="numeric"
              value={customDaysInput}
              onChange={(event) => setCustomDaysInput(event.target.value)}
            />
          ) : null}
          <Input
            id="marketing-audience-min-spend"
            label="Gasto mínimo (USD)"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={spendInput}
            onChange={(event) => setSpendInput(event.target.value)}
            placeholder="0.00"
          />
          <Input
            id="marketing-audience-min-orders"
            label="Pedidos mínimos"
            type="number"
            min="0"
            step="1"
            inputMode="numeric"
            value={ordersInput}
            onChange={(event) => setOrdersInput(event.target.value)}
            placeholder="0"
          />
        </div>

        {filterError ? (
          <p className="marketing-audience__filter-error" role="alert">
            {filterError}
          </p>
        ) : null}
        <div className="marketing-audience__filter-actions">
          <Button variant="secondary" onClick={resetFilters}>
            Limpiar
          </Button>
          <Button onClick={applyFilters}>Aplicar filtros</Button>
        </div>
      </div>

      {status === "loading" ? (
        <p className="marketing-audience__status" role="status" aria-live="polite">
          Calculando audiencia…
        </p>
      ) : status === "error" ? (
        <div className="marketing-audience__status marketing-audience__status--error" role="alert">
          <span>{error}</span>
          <Button size="sm" variant="secondary" onClick={() => void reload()}>
            Reintentar
          </Button>
        </div>
      ) : rows.length === 0 ? (
        <p className="marketing-audience__status" role="status">
          No hay clientes con correo válido para estos filtros.
        </p>
      ) : (
        <>
          <ul className="marketing-audience__list" aria-live="polite">
            {rows.map((customer) => (
              <li key={customer.id} className="marketing-audience__row">
                <div className="marketing-audience__identity">
                  <strong>{customer.name}</strong>
                  <span>{customer.email}</span>
                </div>
                <div className="marketing-audience__metric" data-label="Última compra">
                  <span>{customer.last_purchase_date ? "Última compra" : "Actividad"}</span>
                  <strong>{audienceDate(customer.last_purchase_date)}</strong>
                </div>
                <div className="marketing-audience__metric" data-label="Gasto histórico">
                  <span>Gasto histórico</span>
                  <strong>{audienceMoney(customer.total_spend_minor)}</strong>
                </div>
                <div className="marketing-audience__metric" data-label="Pedidos">
                  <span>Pedidos</span>
                  <strong>{customer.order_count}</strong>
                </div>
              </li>
            ))}
          </ul>
          <div className="marketing-audience__pagination" aria-label="Paginación de audiencia">
            <Button
              size="sm"
              variant="secondary"
              disabled={query.offset === 0}
              onClick={() =>
                setQuery((current) => ({
                  ...current,
                  offset: Math.max(0, current.offset - current.limit),
                }))
              }
            >
              Anterior
            </Button>
            <span>
              {query.offset + 1}–{query.offset + rows.length} de {result?.total ?? 0}
            </span>
            <Button
              size="sm"
              variant="secondary"
              disabled={query.offset + rows.length >= (result?.total ?? 0)}
              onClick={() =>
                setQuery((current) => ({ ...current, offset: current.offset + current.limit }))
              }
            >
              Siguiente
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

export function MarketingCampaignList({
  status,
  campaigns,
  onRetry,
  onCreate,
  onEdit,
  onResults,
  onPrepare,
  onDispatch,
  onPause,
  dispatches = {},
  preparedCounts = {},
  preparingCampaignId,
  dispatchingCampaignId,
  pausingCampaignId,
  resultsCampaignId,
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
                <Badge tone={dispatches[campaign.id]?.state === "armed" ? "success" : "neutral"}>
                  {dispatches[campaign.id]?.state === "armed" ? "Armada" : "Borrador"}
                </Badge>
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
                {onResults ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onResults(campaign.id)}
                    disabled={resultsCampaignId === campaign.id}
                  >
                    <BarChart3 size={14} aria-hidden="true" />
                    {resultsCampaignId === campaign.id ? "Cargando…" : "Ver resultados"}
                  </Button>
                ) : null}
                {onPrepare ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onPrepare(campaign.id)}
                    disabled={preparingCampaignId === campaign.id}
                  >
                    {preparingCampaignId === campaign.id ? "Preparando…" : "Preparar correo"}
                  </Button>
                ) : null}
                {onDispatch &&
                preparedCounts[campaign.id] !== undefined &&
                dispatches[campaign.id]?.state !== "armed" ? (
                  <Button
                    size="sm"
                    onClick={() => onDispatch(campaign.id, preparedCounts[campaign.id] ?? 0)}
                    disabled={
                      preparedCounts[campaign.id] === 0 ||
                      dispatchingCampaignId === campaign.id ||
                      pausingCampaignId === campaign.id
                    }
                  >
                    <Send size={14} aria-hidden="true" />
                    {dispatchingCampaignId === campaign.id
                      ? "Activando…"
                      : `Activar envío (${preparedCounts[campaign.id]})`}
                  </Button>
                ) : null}
                {onPause && dispatches[campaign.id]?.state === "armed" ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => onPause(campaign.id)}
                    disabled={
                      pausingCampaignId === campaign.id || dispatchingCampaignId === campaign.id
                    }
                  >
                    <PauseCircle size={14} aria-hidden="true" />
                    {pausingCampaignId === campaign.id ? "Pausando…" : "Pausar envío"}
                  </Button>
                ) : null}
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
  consents = {},
  consentStatus = "idle",
  consentSavingId,
  consentError,
  onConsentChange,
  onPrepare,
  preparing = false,
  prepareMessage,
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
  const selectedCount =
    draft.selection === "segment" ? snapshots.length : draft.customer_ids.length;
  const validationError = getMarketingDraftError(draft);

  return (
    <Modal
      open
      onClose={saving ? () => undefined : onClose}
      title={title}
      className="marketing-editor-modal"
      footer={
        <>
          {onPrepare ? (
            <Button
              variant="secondary"
              onClick={onPrepare}
              disabled={preparing || saving || loadingDetail || refreshingDetail}
            >
              {preparing ? "Preparando…" : "Preparar correo"}
            </Button>
          ) : null}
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
            {prepareMessage ? (
              <p className="marketing-editor__notice" role="status" aria-live="polite">
                {prepareMessage}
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
                    draft.selection === "segment"
                      ? "marketing-segmented__option marketing-segmented__option--active"
                      : "marketing-segmented__option"
                  }
                  aria-pressed={draft.selection === "segment"}
                  onClick={() => onSelectionChange("segment")}
                >
                  Segmento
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
              ) : draft.selection === "segment" ? (
                <div className="marketing-segmented__segment-summary">
                  <strong>
                    {draft.audience_filter
                      ? audienceFilterDescription(draft.audience_filter)
                      : "Faltan filtros de audiencia"}
                  </strong>
                  <span>
                    {selectedCount > 0
                      ? `${selectedCount} destinatario${selectedCount === 1 ? "" : "s"} congelado${selectedCount === 1 ? "" : "s"} en este borrador.`
                      : "Los destinatarios se resolverán y congelarán al guardar."}
                  </span>
                </div>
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
            <section className="marketing-consent" aria-labelledby="marketing-consent-title">
              <div className="marketing-consent__header">
                <div>
                  <h2 id="marketing-consent-title">Consentimiento de correo</h2>
                  <p>Se vuelve a comprobar antes de preparar la campaña.</p>
                </div>
                <Badge tone="neutral">Local</Badge>
              </div>
              {consentError ? (
                <p
                  className="marketing-consent__status marketing-consent__status--error"
                  role="alert"
                >
                  {consentError}
                </p>
              ) : null}
              {consentStatus === "loading" ? (
                <p className="marketing-consent__status" role="status">
                  Cargando consentimientos…
                </p>
              ) : snapshots.length === 0 ? (
                <p className="marketing-consent__status" role="status">
                  Guarda la campaña para congelar destinatarios y gestionar su consentimiento.
                </p>
              ) : (
                <ul className="marketing-consent__list">
                  {snapshots.map((snapshot) => {
                    const status = consents[snapshot.customer_id]?.status ?? "unknown";
                    return (
                      <li key={snapshot.customer_id} className="marketing-consent__row">
                        <div className="marketing-consent__identity">
                          <strong>{snapshot.name_snapshot}</strong>
                          <span>{snapshot.email_snapshot}</span>
                        </div>
                        <div className="marketing-consent__controls">
                          <Badge tone={consentStatusTone(status)}>
                            {consentStatusLabel(status)}
                          </Badge>
                          <div
                            className="marketing-consent__options"
                            role="group"
                            aria-label={`Consentimiento de ${snapshot.name_snapshot}`}
                          >
                            {(
                              [
                                ["unknown", "Sin confirmar"],
                                ["subscribed", "Suscrito"],
                                ["unsubscribed", "No suscrito"],
                              ] as const
                            ).map(([option, label]) => (
                              <button
                                key={option}
                                type="button"
                                className={
                                  status === option
                                    ? "marketing-consent__option marketing-consent__option--active"
                                    : "marketing-consent__option"
                                }
                                aria-pressed={status === option}
                                disabled={consentSavingId === snapshot.customer_id}
                                onClick={() =>
                                  onConsentChange?.(
                                    snapshot.customer_id,
                                    option as MarketingEmailConsentStatus,
                                  )
                                }
                              >
                                {consentSavingId === snapshot.customer_id && status !== option
                                  ? "…"
                                  : label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <p className="marketing-consent__hint">
                Preparar correo solo crea entradas locales en outbox; no realiza envíos.
              </p>
            </section>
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
                  : draft.selection === "segment"
                    ? selectedCount > 0
                      ? recipientLabel(selectedCount)
                      : "Se resolverán al guardar"
                    : recipientLabel(selectedCount)}
              </strong>
              {draft.selection === "segment" && draft.audience_filter ? (
                <span className="marketing-preview__filter">
                  {audienceFilterDescription(draft.audience_filter)}
                </span>
              ) : null}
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
  const [consents, setConsents] = useState<Record<string, MarketingEmailConsent>>({});
  const [consentStatus, setConsentStatus] = useState<"idle" | "loading" | "error" | "ready">(
    "idle",
  );
  const [consentSavingId, setConsentSavingId] = useState<string | undefined>();
  const [consentError, setConsentError] = useState<string | undefined>();
  const [preparingCampaignId, setPreparingCampaignId] = useState<string | undefined>();
  const [dispatchingCampaignId, setDispatchingCampaignId] = useState<string | undefined>();
  const [pausingCampaignId, setPausingCampaignId] = useState<string | undefined>();
  const [preparedCounts, setPreparedCounts] = useState<Record<string, number>>({});
  const [dispatches, setDispatches] = useState<Record<string, MarketingEmailDispatch>>({});
  const [dispatchTarget, setDispatchTarget] = useState<MarketingDispatchTarget | null>(null);
  const [prepareMessage, setPrepareMessage] = useState<string | undefined>();
  const [resultsCampaign, setResultsCampaign] = useState<MarketingCampaignSummary | null>(null);
  const detailCoordinator = useRef<MarketingCampaignDetailCoordinator | null>(null);
  const customerSearchCoordinator = useRef<MarketingCustomerSearchCoordinator | null>(null);
  const customerSearchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const consentRequestToken = useRef(0);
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
    const snapshots = editor?.snapshots ?? [];
    if (editor?.mode !== "edit" || editor.loadingDetail || snapshots.length === 0) {
      consentRequestToken.current += 1;
      setConsents({});
      setConsentStatus("idle");
      setConsentError(undefined);
      return;
    }
    const token = ++consentRequestToken.current;
    setConsentStatus("loading");
    setConsentError(undefined);
    void listMarketingEmailConsents(snapshots.map((snapshot) => snapshot.customer_id)).then(
      (values) => {
        if (token !== consentRequestToken.current) return;
        setConsents(Object.fromEntries(values.map((value) => [value.customer_id, value])));
        setConsentStatus("ready");
      },
      () => {
        if (token !== consentRequestToken.current) return;
        setConsents({});
        setConsentStatus("error");
        setConsentError(
          "No se pudieron cargar los consentimientos. Puedes reintentar al abrir el borrador.",
        );
      },
    );
  }, [editor?.mode, editor?.loadingDetail, editor?.snapshots]);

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

  function openCreate(audienceFilter?: MarketingAudienceFilter, template?: MarketingTemplate) {
    detailCoordinator.current?.invalidate();
    customerSearchCoordinator.current?.cancel();
    if (customerSearchTimer.current !== undefined) clearTimeout(customerSearchTimer.current);
    const emptyDraft = createEmptyMarketingDraft();
    const templateDraft = template
      ? {
          ...emptyDraft,
          name: template.name,
          subject: template.subject_template,
          message: template.body_template,
        }
      : emptyDraft;
    setDraft(
      audienceFilter
        ? { ...templateDraft, selection: "segment", audience_filter: audienceFilter }
        : templateDraft,
    );
    setEditor({ mode: "create", campaign: null, snapshots: [], loadingDetail: false });
    setCustomerQuery("");
    setCustomerStatus("idle");
    setEditorError(undefined);
    setPrepareMessage(undefined);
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
    setPrepareMessage(undefined);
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
    setPrepareMessage(undefined);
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

  async function changeConsent(customerId: string, nextStatus: MarketingEmailConsentStatus) {
    if (consentSavingId) return;
    setConsentSavingId(customerId);
    setConsentError(undefined);
    try {
      const consent = await updateMarketingEmailConsent(customerId, nextStatus);
      setConsents((current) => ({ ...current, [customerId]: consent }));
      setConsentStatus("ready");
    } catch (error) {
      setConsentError(
        mutationErrorMessage(error, "No se pudo guardar el consentimiento. Inténtalo de nuevo."),
      );
    } finally {
      setConsentSavingId(undefined);
    }
  }

  async function prepareCampaign(campaignId: string) {
    if (preparingCampaignId) return;
    setPreparingCampaignId(campaignId);
    setPrepareMessage(undefined);
    try {
      const result = await prepareMarketingCampaignEmail(campaignId);
      setPreparedCounts((current) => ({ ...current, [campaignId]: result.queued_count }));
      const queued = `${result.queued_count} ${result.queued_count === 1 ? "destinatario preparado" : "destinatarios preparados"}`;
      const skipped =
        result.skipped_count > 0
          ? `; ${result.skipped_count} omitido${result.skipped_count === 1 ? "" : "s"} por consentimiento`
          : "";
      setPrepareMessage(
        `Preparación local completada: ${queued}${skipped}. No se envió ningún correo.`,
      );
    } catch (error) {
      setPrepareMessage(
        mutationErrorMessage(
          error,
          "No se pudo preparar la campaña. Revisa el borrador e inténtalo de nuevo.",
        ),
      );
    } finally {
      setPreparingCampaignId(undefined);
    }
  }

  function requestDispatch(campaignId: string, confirmedCount: number) {
    if (confirmedCount <= 0 || dispatchingCampaignId || pausingCampaignId) return;
    const campaign = campaigns.find((candidate) => candidate.id === campaignId);
    if (!campaign) return;
    setDispatchTarget({
      campaignId,
      campaignName: campaign.name,
      confirmedCount,
    });
    setPrepareMessage(undefined);
  }

  async function confirmDispatch() {
    if (!dispatchTarget || dispatchingCampaignId) return;
    const target = dispatchTarget;
    setDispatchingCampaignId(target.campaignId);
    setPrepareMessage(undefined);
    try {
      const dispatch = await dispatchMarketingCampaignEmail(
        target.campaignId,
        target.confirmedCount,
      );
      setDispatches((current) => ({ ...current, [target.campaignId]: dispatch }));
      setDispatchTarget(null);
      setPrepareMessage(
        `Despacho armado para ${dispatch.eligible_count} destinatario${dispatch.eligible_count === 1 ? "" : "s"}. Gmail aceptará cada solicitud; esto no confirma entrega ni apertura.`,
      );
    } catch (error) {
      setPrepareMessage(
        mutationErrorMessage(error, "No se pudo activar el despacho. Revisa los destinatarios."),
      );
    } finally {
      setDispatchingCampaignId(undefined);
    }
  }

  async function pauseDispatch(campaignId: string) {
    if (pausingCampaignId || dispatchingCampaignId) return;
    setPausingCampaignId(campaignId);
    setPrepareMessage(undefined);
    try {
      const dispatch = await pauseMarketingCampaignEmail(campaignId);
      setDispatches((current) => ({ ...current, [campaignId]: dispatch }));
      setPrepareMessage("Despacho pausado. No se reclamarán nuevos mensajes.");
    } catch (error) {
      setPrepareMessage(mutationErrorMessage(error, "No se pudo pausar el despacho."));
    } finally {
      setPausingCampaignId(undefined);
    }
  }

  function openResults(campaignId: string) {
    const campaign = campaigns.find((candidate) => candidate.id === campaignId);
    if (campaign) setResultsCampaign(campaign);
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
        setEditorError(
          mutationErrorMessage(
            error,
            "No se pudo guardar el borrador. Revisa los datos e inténtalo de nuevo.",
          ),
        );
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
          <Button onClick={() => openCreate()}>
            <MailPlus size={16} strokeWidth={2.4} aria-hidden="true" />
            Nueva campaña
          </Button>
        </div>
      </header>

      <MarketingAudiencePreview onUse={(audienceFilter) => openCreate(audienceFilter)} />

      <MarketingCampaignList
        status={status}
        campaigns={campaigns}
        onRetry={() => void reload()}
        onCreate={openCreate}
        onEdit={openEdit}
        onResults={openResults}
        onPrepare={(id) => void prepareCampaign(id)}
        onDispatch={requestDispatch}
        onPause={(id) => void pauseDispatch(id)}
        dispatches={dispatches}
        preparedCounts={preparedCounts}
        preparingCampaignId={preparingCampaignId}
        dispatchingCampaignId={dispatchingCampaignId}
        pausingCampaignId={pausingCampaignId}
        resultsCampaignId={resultsCampaign?.id}
      />
      <MarketingTemplatesPanel onUse={(template) => openCreate(undefined, template)} />
      {resultsCampaign ? (
        <MarketingCampaignResultsPanel
          campaignId={resultsCampaign.id}
          campaignName={resultsCampaign.name}
          load={getMarketingCampaignResults}
          onClose={() => setResultsCampaign(null)}
        />
      ) : null}
      {prepareMessage && !editor ? (
        <p className="marketing-page__prepare-status" role="status" aria-live="polite">
          {prepareMessage}
        </p>
      ) : null}

      {dispatchTarget ? (
        <Modal
          open
          onClose={dispatchingCampaignId ? () => undefined : () => setDispatchTarget(null)}
          title={`Activar envío de ${dispatchTarget.campaignName}`}
          className="marketing-dispatch-modal"
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => setDispatchTarget(null)}
                disabled={Boolean(dispatchingCampaignId)}
              >
                Cancelar
              </Button>
              <Button
                onClick={() => void confirmDispatch()}
                disabled={Boolean(dispatchingCampaignId)}
              >
                {dispatchingCampaignId ? "Activando…" : "Confirmar activación"}
              </Button>
            </>
          }
        >
          <div className="marketing-dispatch-confirmation">
            <p>
              Se activará el despachador para <strong>{dispatchTarget.confirmedCount}</strong>{" "}
              {dispatchTarget.confirmedCount === 1
                ? "destinatario suscrito"
                : "destinatarios suscritos"}
              .
            </p>
            <p>
              Gmail es gratuito por ahora y recibirá solicitudes individuales. La aceptación de
              Gmail no garantiza entrega ni apertura; puedes pausar el despacho después.
            </p>
          </div>
        </Modal>
      ) : null}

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
            setDraft((current) => ({
              ...current,
              selection,
              customer_ids: selection === "manual" ? current.customer_ids : [],
              audience_filter: selection === "segment" ? current.audience_filter : null,
            }));
            setEditorError(undefined);
          }}
          onCustomerQueryChange={(value) => {
            setCustomerQuery(value);
            searchCustomers(value);
          }}
          onCustomerToggle={toggleCustomer}
          onRetryCustomers={() => searchCustomers(customerQuery)}
          consents={consents}
          consentStatus={consentStatus}
          consentSavingId={consentSavingId}
          consentError={consentError}
          onConsentChange={(customerId, nextStatus) => void changeConsent(customerId, nextStatus)}
          onPrepare={editor.campaign ? () => void prepareCampaign(editor.campaign!.id) : undefined}
          preparing={preparingCampaignId === editor.campaign?.id}
          prepareMessage={prepareMessage}
        />
      ) : null}
    </div>
  );
}
