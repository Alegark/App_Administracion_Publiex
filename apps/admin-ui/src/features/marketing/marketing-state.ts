import type {
  CreateMarketingCampaignRequest,
  Customer,
  CustomerSummary,
  MarketingAudienceFilter,
  MarketingCampaign,
  MarketingCampaignRecipient,
  MarketingCampaignSelection,
  PatchMarketingCampaignRequest,
} from "@publiex/api-contract";
import { MARKETING_CAMPAIGN_STRING_LIMITS } from "@publiex/api-contract";

import { customerDisplayName } from "../customers/useCustomers";

export interface MarketingCampaignDraft {
  name: string;
  subject: string;
  message: string;
  selection: MarketingCampaignSelection;
  customer_ids: string[];
  audience_filter: MarketingAudienceFilter | null;
}

export type MarketingListStatus = "loading" | "error" | "ready";
export type MarketingCustomersStatus = "idle" | "loading" | "error" | "ready";

export interface MarketingCustomerSearchState {
  status: MarketingCustomersStatus;
  customers: Customer[];
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function createEmptyMarketingDraft(): MarketingCampaignDraft {
  return {
    name: "",
    subject: "",
    message: "",
    selection: "all",
    customer_ids: [],
    audience_filter: null,
  };
}

export function marketingCampaignToDraft(campaign: MarketingCampaign): MarketingCampaignDraft {
  return {
    name: campaign.name,
    subject: campaign.subject,
    message: campaign.message,
    selection: campaign.selection,
    customer_ids:
      campaign.selection === "manual"
        ? campaign.recipients.map((recipient) => recipient.customer_id)
        : [],
    audience_filter: campaign.audience_filter ?? null,
  };
}

export function getUnresolvedMarketingSnapshots(
  snapshots: readonly MarketingCampaignRecipient[],
  selectedIds: readonly string[],
  loadedCustomerIds: readonly string[],
): MarketingCampaignRecipient[] {
  const selected = new Set(selectedIds);
  const loaded = new Set(loadedCustomerIds);
  return snapshots.filter(
    (snapshot) => selected.has(snapshot.customer_id) && !loaded.has(snapshot.customer_id),
  );
}

export function mergeMarketingRecipientSnapshots(
  previous: readonly MarketingCampaignRecipient[],
  latest: readonly MarketingCampaignRecipient[],
): MarketingCampaignRecipient[] {
  const merged = new Map(previous.map((snapshot) => [snapshot.customer_id, snapshot]));
  for (const snapshot of latest) merged.set(snapshot.customer_id, snapshot);
  return [...merged.values()];
}

function normalizedText(value: string): string {
  return value.trim();
}

export function draftToCreateInput(draft: MarketingCampaignDraft): CreateMarketingCampaignRequest {
  const base = {
    name: normalizedText(draft.name),
    subject: normalizedText(draft.subject),
    message: normalizedText(draft.message),
    selection: draft.selection,
  } as const;
  if (draft.selection === "manual") return { ...base, customer_ids: [...draft.customer_ids] };
  if (draft.selection === "segment") {
    return { ...base, audience_filter: draft.audience_filter };
  }
  return base;
}

export function draftToPatchInput(draft: MarketingCampaignDraft): PatchMarketingCampaignRequest {
  return draftToCreateInput(draft);
}

export function isMarketingCustomerEmail(value: string | null): boolean {
  const email = value?.trim() ?? "";
  return email.length <= 320 && EMAIL_PATTERN.test(email);
}

export function filterMarketingCustomers(
  customers: readonly Customer[],
  query: string,
): Customer[] {
  const normalizedQuery = query.trim().toLocaleLowerCase();
  return customers.filter((customer) => {
    if (!isMarketingCustomerEmail(customer.email)) return false;
    if (!normalizedQuery) return true;
    const name = customerDisplayName(customer).toLocaleLowerCase();
    return (
      name.includes(normalizedQuery) ||
      customer.email!.toLocaleLowerCase().includes(normalizedQuery)
    );
  });
}

export function getMarketingDraftError(draft: MarketingCampaignDraft): string | undefined {
  const name = normalizedText(draft.name);
  const subject = normalizedText(draft.subject);
  const message = normalizedText(draft.message);
  if (!name || !subject || !message) return "Completa nombre, asunto y mensaje.";
  if (name.length > MARKETING_CAMPAIGN_STRING_LIMITS.name) {
    return `El nombre no puede superar ${MARKETING_CAMPAIGN_STRING_LIMITS.name} caracteres.`;
  }
  if (subject.length > MARKETING_CAMPAIGN_STRING_LIMITS.subject) {
    return `El asunto no puede superar ${MARKETING_CAMPAIGN_STRING_LIMITS.subject} caracteres.`;
  }
  if (message.length > MARKETING_CAMPAIGN_STRING_LIMITS.message) {
    return `El mensaje no puede superar ${MARKETING_CAMPAIGN_STRING_LIMITS.message} caracteres.`;
  }
  if (draft.selection === "manual" && draft.customer_ids.length === 0) {
    return "Selecciona al menos un cliente con correo.";
  }
  if (
    draft.selection === "segment" &&
    (!draft.audience_filter ||
      (draft.audience_filter.segment === "all" &&
        draft.audience_filter.min_spend_minor === 0 &&
        draft.audience_filter.min_orders === 0))
  ) {
    return "Selecciona filtros de audiencia antes de guardar.";
  }
  return undefined;
}

export interface MarketingCampaignDetailCoordinator {
  load: (id: string, onSuccess: (campaign: MarketingCampaign) => void, onError: () => void) => void;
  invalidate: () => void;
}

export function createMarketingCampaignDetailCoordinator(
  loader: (id: string) => Promise<MarketingCampaign>,
): MarketingCampaignDetailCoordinator {
  let requestToken = 0;

  return {
    load(id, onSuccess, onError) {
      const token = ++requestToken;
      void loader(id).then(
        (campaign) => {
          if (token === requestToken) onSuccess(campaign);
        },
        () => {
          if (token === requestToken) onError();
        },
      );
    },
    invalidate() {
      requestToken += 1;
    },
  };
}

export interface MarketingCustomerSearchCoordinator {
  search: (query: string, publish: (state: MarketingCustomerSearchState) => void) => Promise<void>;
  cancel: () => void;
}

export function createMarketingCustomerSearchCoordinator(
  listLoader: (query?: { q?: string }) => Promise<readonly Pick<CustomerSummary, "id">[]>,
  detailLoader: (id: string) => Promise<Customer>,
): MarketingCustomerSearchCoordinator {
  let requestToken = 0;

  return {
    async search(query, publish) {
      const normalizedQuery = query.trim();
      const token = ++requestToken;
      if (!normalizedQuery) {
        publish({ status: "idle", customers: [] });
        return;
      }

      publish({ status: "loading", customers: [] });
      try {
        const summaries = await listLoader({ q: normalizedQuery });
        if (token !== requestToken) return;
        const results = await Promise.allSettled(
          summaries.map((summary) => detailLoader(summary.id)),
        );
        if (token !== requestToken) return;
        publish({
          status: "ready",
          customers: results.flatMap((result) =>
            result.status === "fulfilled" && isMarketingCustomerEmail(result.value.email)
              ? [result.value]
              : [],
          ),
        });
      } catch {
        if (token === requestToken) publish({ status: "error", customers: [] });
      }
    },
    cancel() {
      requestToken += 1;
    },
  };
}
