import { describe, expect, it } from "vitest";

import {
  isExportSettingsResponse,
  isUpdateExportSettingsRequest,
  validateExportSettingsRequest,
} from "./export-settings-validators";

const response = {
  default_folder: "Descargas/Publiex",
  revision: 1,
  updated_at: "2026-08-27T12:00:00.000Z",
  request_id: "request-exports",
} as const;

describe("export settings validators", () => {
  it("acepta la respuesta y el request sin metadatos de respuesta", () => {
    expect(isExportSettingsResponse(response)).toBe(true);
    expect(
      isUpdateExportSettingsRequest({ default_folder: response.default_folder, revision: 1 }),
    ).toBe(true);
    expect(validateExportSettingsRequest({ default_folder: "", revision: 1 })).toBeUndefined();
  });

  it("rechaza secretos, revisiones invalidas y controles", () => {
    expect(isExportSettingsResponse({ ...response, secret: "no" })).toBe(false);
    expect(isUpdateExportSettingsRequest({ default_folder: "x", revision: 0 })).toBe(false);
    expect(validateExportSettingsRequest({ default_folder: "x\u0000y", revision: 1 })).toMatch(
      /carpeta/i,
    );
  });
});
