// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CustomerSummary } from "@publiex/api-contract";
import { ToastProvider } from "@publiex/ui";

import { CustomersPage } from "./CustomersPage";

const mocks = vi.hoisted(() => ({
  useCustomers: vi.fn(),
  getGoogleContactsImportStatus: vi.fn(),
  listGoogleContactsProposals: vi.fn(),
}));

vi.mock("./useCustomers", async () => {
  const actual = await vi.importActual<typeof import("./useCustomers")>("./useCustomers");
  return { ...actual, useCustomers: mocks.useCustomers };
});

vi.mock("./google-contacts-api", async () => {
  const actual =
    await vi.importActual<typeof import("./google-contacts-api")>("./google-contacts-api");
  return {
    ...actual,
    getGoogleContactsImportStatus: mocks.getGoogleContactsImportStatus,
    listGoogleContactsProposals: mocks.listGoogleContactsProposals,
  };
});

const pageCustomers: CustomerSummary[] = [
  {
    id: "customer-1",
    type: "persona",
    name: "Con saldo",
    legal_name: null,
    trade_name: null,
    phone: "+584141111111",
    order_count: 2,
    total_spend_minor: 5000,
    balance_minor: 1200,
    last_purchase_date: "2026-09-01",
    revision: 1,
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-09-01T00:00:00.000Z",
  },
  {
    id: "customer-2",
    type: "persona",
    name: "Sin compras",
    legal_name: null,
    trade_name: null,
    phone: "+584142222222",
    order_count: 0,
    total_spend_minor: 0,
    balance_minor: 0,
    last_purchase_date: null,
    revision: 1,
    created_at: "2025-01-01T00:00:00.000Z",
    updated_at: "2025-01-01T00:00:00.000Z",
  },
];

describe("CustomersPage header summary", () => {
  afterEach(() => {
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  beforeEach(() => {
    mocks.useCustomers.mockReturnValue({
      status: "ready",
      customers: pageCustomers,
      reload: vi.fn().mockResolvedValue(undefined),
      begin: vi.fn(),
    });
    mocks.getGoogleContactsImportStatus.mockResolvedValue({
      status: "disconnected",
      account_email_masked: null,
      granted_scopes: [],
      source_group_resource_name: null,
      last_attempt_at: null,
      last_success_at: null,
      next_eligible_at: null,
      last_error_code: null,
      running_run_id: null,
      pending_proposal_count: 0,
      sync_interval_hours: 12,
    });
    mocks.listGoogleContactsProposals.mockResolvedValue({
      proposals: [],
      total: 0,
      limit: 50,
      offset: 0,
      request_id: "test",
    });
  });

  it("no inventa totales de saldo o inactividad a partir de la página actual", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        <ToastProvider>
          <CustomersPage onNavigate={() => undefined} />
        </ToastProvider>,
      );
    });
    await act(async () => undefined);

    const heading = container.querySelector(".page__heading");
    expect(heading?.textContent).toContain("2 clientes");
    expect(heading?.textContent).not.toContain("con saldo");
    expect(heading?.textContent).not.toContain("por contactar");
    expect(container.textContent).toContain("Con saldo");
    expect(container.textContent).toContain("+6 meses sin comprar");
  });
});
