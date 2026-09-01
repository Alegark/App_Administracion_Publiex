import { describe, expect, it } from "vitest";

import {
  isUpdateWebsitePublicationRequest,
  isUpdateWebsiteRateRequest,
  isWebsiteOverviewResponse,
  isWebsitePublicationResponse,
  isWebsiteRateResponse,
  validateWebsiteRateRequest,
} from "./website-validators";

const rate = {
  id: "rate-1",
  ves_minor_per_usd: 10050,
  source: "manual",
  effective_at: "2026-08-27T12:00:00.000Z",
  revision: 1,
  created_at: "2026-08-27T12:00:00.000Z",
};

const publication = {
  status: "offline" as const,
  automatic_publish: false,
  products_total: 2,
  products_visible: 1,
  images_total: 0,
  pending_changes: 0,
  error_count: 0,
  last_published_at: null,
  last_error: null,
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
};

describe("website validators", () => {
  it("acepta resumen, historial y estado de publicación con formas cerradas", () => {
    expect(isWebsiteRateResponse({ current: rate, history: [rate], request_id: "r1" })).toBe(true);
    expect(isWebsitePublicationResponse({ publication, request_id: "r2" })).toBe(true);
    expect(isWebsiteOverviewResponse({ rate, publication, request_id: "r3" })).toBe(true);
  });

  it("acepta la primera tasa sin revisión y actualizaciones con revisión", () => {
    expect(
      isUpdateWebsiteRateRequest({
        ves_minor_per_usd: 10050,
        source: "manual",
        expected_revision: null,
      }),
    ).toBe(true);
    expect(
      isUpdateWebsiteRateRequest({
        ves_minor_per_usd: 10100,
        source: "BCV",
        expected_revision: 1,
      }),
    ).toBe(true);
    expect(isUpdateWebsitePublicationRequest({ automatic_publish: true, revision: 1 })).toBe(true);
  });

  it("rechaza tasas inválidas o claves no declaradas", () => {
    expect(
      validateWebsiteRateRequest({
        ves_minor_per_usd: 0,
        source: "manual",
        expected_revision: null,
      }),
    ).toMatch(/no es válida/i);
    expect(
      isUpdateWebsiteRateRequest({
        ves_minor_per_usd: 10050,
        source: "manual",
        expected_revision: null,
        extra: true,
      }),
    ).toBe(false);
    expect(isUpdateWebsitePublicationRequest({ automatic_publish: true, revision: 0 })).toBe(false);
    expect(isWebsiteRateResponse({ current: rate, history: [], request_id: "" })).toBe(false);
  });
});
