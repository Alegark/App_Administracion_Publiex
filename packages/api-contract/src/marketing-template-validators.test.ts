import { describe, expect, it } from "vitest";

import {
  isCreateMarketingTemplateRequest,
  isMarketingTemplate,
  isMarketingTemplateListResponse,
  isMarketingTemplateResponse,
  isPatchMarketingTemplateRequest,
} from "./marketing-template-validators";

const template = {
  id: "template-1",
  name: "Reactivación",
  subject_template: "Hola {{nombre}}",
  body_template: "Tenemos novedades para ti.\nVisítanos hoy.",
  is_active: true,
  revision: 1,
  created_at: "2026-08-28T12:00:00.000Z",
  updated_at: "2026-08-28T12:00:00.000Z",
  archived_at: null,
};

describe("marketing template contracts", () => {
  it("acepta alta y edición estrictas con cuerpo multilínea", () => {
    expect(
      isCreateMarketingTemplateRequest({
        name: " Reactivación ",
        subject_template: "Hola {{nombre}}",
        body_template: "Primera línea\nSegunda línea",
      }),
    ).toBe(true);
    expect(isPatchMarketingTemplateRequest({ is_active: false })).toBe(true);
    expect(isPatchMarketingTemplateRequest({ body_template: "  actualizado\n" })).toBe(true);
  });

  it("rechaza campos extra, cuerpos vacíos y controles inseguros", () => {
    expect(
      isCreateMarketingTemplateRequest({
        name: "Plantilla",
        subject_template: "Asunto",
        body_template: "Mensaje",
        provider: "smtp",
      }),
    ).toBe(false);
    expect(
      isCreateMarketingTemplateRequest({
        name: "Plantilla",
        subject_template: "Asunto\nInyectado",
        body_template: "Mensaje",
      }),
    ).toBe(false);
    expect(isPatchMarketingTemplateRequest({})).toBe(false);
    expect(isPatchMarketingTemplateRequest({ body_template: "\u0000" })).toBe(false);
  });

  it("valida respuestas y conserva archived_at como metadato explícito", () => {
    expect(isMarketingTemplate(template)).toBe(true);
    expect(isMarketingTemplateResponse({ template, request_id: "req-1" })).toBe(true);
    expect(isMarketingTemplateListResponse({ templates: [template], request_id: "req-2" })).toBe(
      true,
    );
    expect(isMarketingTemplate({ ...template, updated_by: "owner" })).toBe(false);
    expect(isMarketingTemplate({ ...template, archived_at: "not-a-date" })).toBe(false);
  });
});
