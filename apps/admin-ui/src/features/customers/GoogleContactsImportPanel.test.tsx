// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { GoogleContactProposal } from "@publiex/api-contract";

import { GoogleContactsImportPanel } from "./GoogleContactsImportPanel";
import {
  confirmGoogleContactsProposals,
  GoogleContactsCustomerApiError,
  getGoogleContactsImportStatus,
  listGoogleContactsProposals,
  triggerGoogleContactsSync,
} from "./google-contacts-api";

vi.mock("./google-contacts-api", async () => {
  const actual =
    await vi.importActual<typeof import("./google-contacts-api")>("./google-contacts-api");
  return {
    ...actual,
    confirmGoogleContactsProposals: vi.fn(),
    getGoogleContactsImportStatus: vi.fn(),
    listGoogleContactsProposals: vi.fn(),
    triggerGoogleContactsSync: vi.fn(),
  };
});

const connection = {
  status: "ready",
  account_email_masked: "c***@example.test",
  granted_scopes: ["https://www.googleapis.com/auth/contacts.readonly"],
  source_group_resource_name: null,
  last_attempt_at: "2026-09-15T10:00:00.000Z",
  last_success_at: "2026-09-15T09:00:00.000Z",
  next_eligible_at: "2026-09-15T21:00:00.000Z",
  last_error_code: null,
  running_run_id: null,
  pending_proposal_count: 1,
  sync_interval_hours: 12,
} as const;

const proposal: GoogleContactProposal = {
  id: "proposal-1",
  run_id: "run-1",
  contact_record_id: "record-1",
  resource_name: "people/c123",
  previous_resource_name: null,
  source_display_name: "  Ana   Pérez ",
  normalized_display_name: "Ana Pérez",
  source_email: "ana@example.test",
  phones: [
    {
      source_value: "+584141234567",
      canonical_e164: "+584141234567",
      source_primary: true,
      type: "mobile",
      normalization_status: "valid",
    },
  ],
  source_etag: "etag-1",
  source_updated_at: "2026-09-15T08:00:00.000Z",
  source_deleted_at: null,
  action: "create_customer",
  classification: "new",
  candidate_customer_id: null,
  candidate_customer_name: null,
  candidate_customer_revision: null,
  proposed_type: "persona",
  proposed_name: "Ana Pérez",
  proposed_legal_name: null,
  proposed_trade_name: null,
  proposed_email: "ana@example.test",
  proposed_phone: "+584141234567",
  proposed_whatsapp_available: false,
  conflicting_fields: [],
  decision: "pending",
  decided_by: null,
  decided_at: null,
  created_at: "2026-09-15T09:00:00.000Z",
  updated_at: "2026-09-15T09:00:00.000Z",
};

const existingProposal: GoogleContactProposal = {
  ...proposal,
  id: "proposal-existing",
  action: "update_customer",
  classification: "exact_phone",
  candidate_customer_id: "customer-1",
  candidate_customer_name: "Cliente existente",
  candidate_customer_revision: 3,
};

const linkProposal: GoogleContactProposal = {
  ...existingProposal,
  id: "proposal-link",
  action: "link_customer",
};

describe("GoogleContactsImportPanel", () => {
  beforeEach(() => {
    vi.mocked(getGoogleContactsImportStatus).mockResolvedValue(connection);
    vi.mocked(listGoogleContactsProposals).mockResolvedValue({
      proposals: [proposal],
      total: 1,
      limit: 100,
      offset: 0,
      request_id: "request-1",
    });
    vi.mocked(confirmGoogleContactsProposals).mockResolvedValue({
      result: { applied: [proposal.id], rejected: [], conflicts: [], superseded: [] },
      request_id: "request-2",
    });
    vi.mocked(triggerGoogleContactsSync).mockResolvedValue({
      id: "run-2",
      trigger: "manual",
      status: "ready_for_review",
      cursor_before: null,
      cursor_after: "cursor-2",
      contacts_seen: 1,
      contacts_allowed: 1,
      proposals_created: 1,
      proposals_superseded: 0,
      invalid_count: 0,
      conflict_count: 0,
      started_at: "2026-09-15T09:00:00.000Z",
      completed_at: "2026-09-15T09:00:01.000Z",
      last_error_code: null,
    });
  });

  afterEach(() => {
    document.body.replaceChildren();
    vi.clearAllMocks();
  });

  it("loads the preview categories and keeps confirmation disabled until a row is selected", async () => {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<GoogleContactsImportPanel />);
      await Promise.resolve();
    });
    await act(async () => undefined);

    expect(container.textContent).toContain("Importar contactos de Google");
    expect(container.textContent).toContain("Nuevos (1)");
    expect(container.textContent).toContain("Ana Pérez");
    expect(container.textContent).toContain("Confirmo disponibilidad de WhatsApp");
    const confirm = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Confirmar selección"),
    );
    expect(confirm).toHaveProperty("disabled", true);

    const useProposal = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Usar propuesta"),
    );
    expect(useProposal).not.toBeNull();
    await act(async () => (useProposal as HTMLButtonElement).click());

    expect(
      [...container.querySelectorAll("button")].find((button) =>
        button.textContent?.includes("Confirmar selección"),
      ),
    ).toHaveProperty("disabled", false);

    await act(async () =>
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("Confirmar selección"))
        ?.click(),
    );
    expect(confirmGoogleContactsProposals).toHaveBeenCalledWith([
      expect.objectContaining({
        proposal_id: proposal.id,
        decision: "accept",
        chosen_phone: "+584141234567",
      }),
    ]);
    const [decisions] = vi.mocked(confirmGoogleContactsProposals).mock.calls[0] ?? [];
    expect(decisions?.[0]).not.toHaveProperty("whatsapp_available");
    root.unmount();
  });

  it("does not render for an unauthorized session boundary", async () => {
    vi.mocked(getGoogleContactsImportStatus).mockRejectedValue(
      new GoogleContactsCustomerApiError("forbidden", 403, "FORBIDDEN"),
    );
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<GoogleContactsImportPanel />);
      await Promise.resolve();
    });
    await act(async () => undefined);

    expect(container.textContent).toBe("");
    root.unmount();
  });

  it("preserves the type of an existing candidate and omits it from confirmation", async () => {
    vi.mocked(listGoogleContactsProposals).mockResolvedValue({
      proposals: [existingProposal],
      total: 1,
      limit: 100,
      offset: 0,
      request_id: "request-existing",
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<GoogleContactsImportPanel />);
      await Promise.resolve();
    });
    await act(async () => undefined);

    expect(container.textContent).toContain("Se conserva el tipo del Cliente existente.");
    expect(container.querySelectorAll('[role="combobox"]')).toHaveLength(1);

    await act(async () =>
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("Usar propuesta"))
        ?.click(),
    );
    await act(async () =>
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("Confirmar selección"))
        ?.click(),
    );

    const [decisions] = vi.mocked(confirmGoogleContactsProposals).mock.calls[0] ?? [];
    expect(decisions?.[0]).not.toHaveProperty("customer_type");
    root.unmount();
  });

  it("does not offer ignored edits for a link-only proposal", async () => {
    vi.mocked(listGoogleContactsProposals).mockResolvedValue({
      proposals: [linkProposal],
      total: 1,
      limit: 100,
      offset: 0,
      request_id: "request-link",
    });
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(<GoogleContactsImportPanel />);
      await Promise.resolve();
    });
    await act(async () => undefined);

    expect(container.textContent).toContain("Se conserva el nombre del Cliente existente.");
    expect(container.textContent).toContain("Se conserva el correo del Cliente existente.");
    expect(container.textContent).toContain("Se conserva WhatsApp del Cliente existente");
    expect(container.textContent).toContain("Teléfono para el vínculo");

    await act(async () =>
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("Usar propuesta"))
        ?.click(),
    );
    await act(async () =>
      [...container.querySelectorAll("button")]
        .find((button) => button.textContent?.includes("Confirmar selección"))
        ?.click(),
    );

    const [decisions] = vi.mocked(confirmGoogleContactsProposals).mock.calls[0] ?? [];
    expect(decisions?.[0]).toMatchObject({
      proposal_id: linkProposal.id,
      decision: "accept",
      customer_id: "customer-1",
      customer_revision: 3,
      chosen_phone: "+584141234567",
    });
    expect(decisions?.[0]).not.toHaveProperty("customer_type");
    expect(decisions?.[0]).not.toHaveProperty("normalized_name");
    expect(decisions?.[0]).not.toHaveProperty("email");
    expect(decisions?.[0]).not.toHaveProperty("whatsapp_available");
    root.unmount();
  });
});
