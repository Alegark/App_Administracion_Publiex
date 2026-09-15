import { describe, expect, it } from "vitest";

import {
  GOOGLE_CONTACTS_SCOPE,
  GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS,
  isConfirmGoogleContactProposal,
  isGoogleContactProposal,
  isGoogleContactsConnectionSnapshot,
  isGoogleContactsConfirmRequest,
  isGoogleContactsDisconnectRequest,
  isGoogleContactsStatusResponse,
} from "./google-contacts";

const timestamp = "2026-09-15T12:00:00.000Z";

function proposal(overrides: Record<string, unknown> = {}) {
  return {
    id: "proposal-1",
    run_id: "run-1",
    contact_record_id: "record-1",
    resource_name: "people/c123",
    previous_resource_name: null,
    source_display_name: "Ada Lovelace",
    normalized_display_name: "Ada Lovelace",
    source_email: "ada@example.test",
    phones: [
      {
        source_value: "+58 414 1234567",
        canonical_e164: "+584141234567",
        source_primary: true,
        type: "mobile",
        normalization_status: "valid",
      },
    ],
    source_etag: "etag-1",
    source_updated_at: timestamp,
    source_deleted_at: null,
    action: "create_customer",
    classification: "new",
    candidate_customer_id: null,
    candidate_customer_name: null,
    candidate_customer_revision: null,
    proposed_type: "persona",
    proposed_name: "Ada Lovelace",
    proposed_legal_name: null,
    proposed_trade_name: null,
    proposed_email: "ada@example.test",
    proposed_phone: "+584141234567",
    proposed_whatsapp_available: false,
    conflicting_fields: [],
    decision: "pending",
    decided_by: null,
    decided_at: null,
    created_at: timestamp,
    updated_at: timestamp,
    ...overrides,
  };
}

describe("Google Contacts contracts", () => {
  it("keeps the readonly scope and twelve-hour policy explicit", () => {
    expect(GOOGLE_CONTACTS_SCOPE).toBe("https://www.googleapis.com/auth/contacts.readonly");
    expect(GOOGLE_CONTACTS_SYNC_INTERVAL_HOURS).toBe(12);
  });

  it("accepts allowlisted status and proposal payloads only", () => {
    const connection = {
      status: "ready",
      account_email_masked: "ad••@example.test",
      granted_scopes: [GOOGLE_CONTACTS_SCOPE],
      source_group_resource_name: null,
      last_attempt_at: timestamp,
      last_success_at: timestamp,
      next_eligible_at: "2026-09-16T00:00:00.000Z",
      last_error_code: null,
      running_run_id: null,
      pending_proposal_count: 1,
      sync_interval_hours: 12,
    };
    expect(isGoogleContactsConnectionSnapshot(connection)).toBe(true);
    expect(isGoogleContactsStatusResponse({ connection, request_id: "req-1" })).toBe(true);
    expect(isGoogleContactProposal(proposal())).toBe(true);
    expect(isGoogleContactProposal(proposal({ proposed_whatsapp_available: true }))).toBe(false);
    expect(isGoogleContactProposal(proposal({ secret: "refresh-token" }))).toBe(false);
  });

  it("requires explicit confirmation and keeps the WhatsApp declaration separate", () => {
    expect(isGoogleContactsDisconnectRequest({ confirm: true })).toBe(true);
    expect(isGoogleContactsDisconnectRequest({ confirm: false })).toBe(false);
    expect(
      isConfirmGoogleContactProposal({
        proposal_id: "proposal-1",
        decision: "accept",
        chosen_phone: "+584141234567",
        whatsapp_available: true,
      }),
    ).toBe(true);
    expect(
      isGoogleContactsConfirmRequest({
        proposals: [
          { proposal_id: "proposal-1", decision: "accept" },
          { proposal_id: "proposal-1", decision: "reject" },
        ],
      }),
    ).toBe(false);
  });
});
