import { describe, expect, it } from "vitest";

import type { Customer, MarketingCampaign } from "@publiex/api-contract";

import {
  createMarketingCampaignDetailCoordinator,
  createMarketingCustomerSearchCoordinator,
  createEmptyMarketingDraft,
  draftToCreateInput,
  draftToPatchInput,
  filterMarketingCustomers,
  getMarketingDraftError,
  getUnresolvedMarketingSnapshots,
  mergeMarketingRecipientSnapshots,
  marketingCampaignToDraft,
} from "./marketing-state";

const customer = (overrides: Partial<Customer> = {}): Customer => ({
  id: "customer-1",
  type: "persona",
  name: "Carlos Pérez",
  legal_name: null,
  trade_name: null,
  document_type: null,
  document_number: null,
  phone: null,
  whatsapp_available: false,
  whatsapp_phone: null,
  email: "carlos@example.com",
  address: null,
  city: null,
  revision: 1,
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
  ...overrides,
});

const campaign: MarketingCampaign = {
  id: "campaign-1",
  name: "Reactivación",
  subject: "Novedades",
  message: "Hola",
  channel: "email",
  status: "draft",
  selection: "manual",
  recipient_count: 1,
  revision: 3,
  created_by: "owner",
  updated_by: "owner",
  created_at: "2026-08-20T00:00:00.000Z",
  updated_at: "2026-08-20T00:00:00.000Z",
  recipients: [
    {
      campaign_id: "campaign-1",
      customer_id: "customer-1",
      name_snapshot: "Carlos Pérez",
      email_snapshot: "carlos@example.com",
      status: "draft",
      error: null,
    },
  ],
};

describe("marketing state helpers", () => {
  it("crea un borrador vacío y conserva snapshots al editar", () => {
    expect(createEmptyMarketingDraft()).toEqual({
      name: "",
      subject: "",
      message: "",
      selection: "all",
      customer_ids: [],
      audience_filter: null,
    });
    expect(marketingCampaignToDraft(campaign)).toEqual({
      name: "Reactivación",
      subject: "Novedades",
      message: "Hola",
      selection: "manual",
      customer_ids: ["customer-1"],
      audience_filter: null,
    });
  });

  it("envía selección manual exacta y no infiere destinatarios para todos", () => {
    const all = { ...createEmptyMarketingDraft(), name: "Todos", subject: "A", message: "M" };
    const manual = {
      ...all,
      selection: "manual" as const,
      customer_ids: ["customer-2", "customer-1"],
    };
    expect(draftToCreateInput(all)).toEqual({
      name: "Todos",
      subject: "A",
      message: "M",
      selection: "all",
    });
    expect(draftToCreateInput(manual)).toEqual({
      name: "Todos",
      subject: "A",
      message: "M",
      selection: "manual",
      customer_ids: ["customer-2", "customer-1"],
    });
    expect(draftToPatchInput(manual)).toEqual(draftToCreateInput(manual));
  });

  it("serializa el filtro de un segmento y no mezcla IDs manuales", () => {
    const segment = {
      ...createEmptyMarketingDraft(),
      name: "Inactivos",
      subject: "Novedades",
      message: "Hola",
      selection: "segment" as const,
      audience_filter: {
        segment: "inactive_custom" as const,
        inactive_days: 90,
        min_spend_minor: 1000,
        min_orders: 1,
      },
    };
    expect(draftToCreateInput(segment)).toEqual({
      name: "Inactivos",
      subject: "Novedades",
      message: "Hola",
      selection: "segment",
      audience_filter: segment.audience_filter,
    });
    expect(getMarketingDraftError(segment)).toBeUndefined();
    expect(getMarketingDraftError({ ...segment, audience_filter: null })).toContain(
      "filtros de audiencia",
    );
  });

  it("filtra clientes por email válido y búsqueda sin alterar selección", () => {
    const customers = [
      customer(),
      customer({ id: "customer-2", name: "Ana", email: null }),
      customer({ id: "customer-3", name: "Carla", email: "carla@example.com" }),
    ];
    expect(filterMarketingCustomers(customers, "carla").map((item) => item.id)).toEqual([
      "customer-3",
    ]);
    expect(filterMarketingCustomers(customers, "").map((item) => item.id)).toEqual([
      "customer-1",
      "customer-3",
    ]);
  });

  it("valida campos requeridos y selección manual antes de guardar", () => {
    expect(getMarketingDraftError(createEmptyMarketingDraft())).toBe(
      "Completa nombre, asunto y mensaje.",
    );
    expect(
      getMarketingDraftError({
        ...createEmptyMarketingDraft(),
        name: "Nombre",
        subject: "Asunto",
        message: "Mensaje",
        selection: "manual",
      }),
    ).toBe("Selecciona al menos un cliente con correo.");
    expect(
      getMarketingDraftError({
        ...createEmptyMarketingDraft(),
        name: "Nombre",
        subject: "Asunto",
        message: "Mensaje",
      }),
    ).toBeUndefined();
  });

  it("conserva snapshots seleccionados que no están en resultados actuales", () => {
    const snapshots = campaign.recipients;
    expect(getUnresolvedMarketingSnapshots(snapshots, ["customer-1"], [])).toEqual(snapshots);
    expect(getUnresolvedMarketingSnapshots(snapshots, ["customer-1"], ["customer-1"])).toEqual([]);
    expect(getUnresolvedMarketingSnapshots(snapshots, [], [])).toEqual([]);
    expect(mergeMarketingRecipientSnapshots(snapshots, [])).toEqual(snapshots);
  });

  it("ignora respuestas tardías del detalle después de una nueva carga", async () => {
    let resolveFirst!: (value: MarketingCampaign) => void;
    let resolveSecond!: (value: MarketingCampaign) => void;
    const loader = (id: string) =>
      new Promise<MarketingCampaign>((resolve) => {
        if (id === "first") resolveFirst = resolve;
        else resolveSecond = resolve;
      });
    const coordinator = createMarketingCampaignDetailCoordinator(loader);
    const received: string[] = [];

    coordinator.load(
      "first",
      (value) => received.push(value.id),
      () => received.push("error"),
    );
    coordinator.load(
      "second",
      (value) => received.push(value.id),
      () => received.push("error"),
    );
    resolveFirst({ ...campaign, id: "first" });
    resolveSecond({ ...campaign, id: "second" });
    await Promise.resolve();
    await Promise.resolve();

    expect(received).toEqual(["second"]);
  });

  it("recupera la revisión vigente sin reemplazar el borrador del usuario", async () => {
    let resolveLatest!: (value: MarketingCampaign) => void;
    const coordinator = createMarketingCampaignDetailCoordinator(
      () => new Promise<MarketingCampaign>((resolve) => (resolveLatest = resolve)),
    );
    const draft = { ...marketingCampaignToDraft(campaign), subject: "Cambio del usuario" };
    let latest: MarketingCampaign | undefined;
    coordinator.load(
      "campaign-1",
      (value) => (latest = value),
      () => undefined,
    );
    resolveLatest({ ...campaign, revision: 4, subject: "Asunto remoto" });
    await Promise.resolve();

    expect(latest?.revision).toBe(4);
    expect(draft.subject).toBe("Cambio del usuario");
  });

  it("cancela búsquedas obsoletas y detalla solo resultados del query vigente", async () => {
    let resolveFirst!: (value: Customer[]) => void;
    let resolveSecond!: (value: Customer[]) => void;
    const listLoader = (query?: { q?: string }) =>
      new Promise<Customer[]>((resolve) => {
        if (query?.q === "carlos") resolveFirst = resolve;
        else resolveSecond = resolve;
      });
    const details = new Map<string, Customer>([
      [customer().id, customer()],
      ["customer-2", customer({ id: "customer-2", name: "Ana", email: "ana@example.com" })],
    ]);
    const detailLoader = async (id: string) => details.get(id)!;
    const coordinator = createMarketingCustomerSearchCoordinator(listLoader, detailLoader);
    const states: string[] = [];

    const first = coordinator.search("carlos", (state) => states.push(state.status));
    const second = coordinator.search("ana", (state) => states.push(state.status));
    resolveFirst([customer()]);
    resolveSecond([customer({ id: "customer-2", name: "Ana", email: "ana@example.com" })]);
    await Promise.all([first, second]);

    expect(states).toEqual(["loading", "loading", "ready"]);
  });
});
