export const EXPORT_SETTINGS_LIMITS = {
  default_folder: 512,
} as const;

export type ExportSettings = {
  readonly default_folder: string;
  readonly revision: number;
  readonly updated_at: string;
};

export type ExportSettingsResponse = ExportSettings & {
  readonly request_id: string;
};

export type UpdateExportSettingsRequest = Omit<ExportSettings, "updated_at">;

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const expected = new Set(keys);
  return (
    Object.keys(value).every((key) => expected.has(key)) &&
    expected.size === Object.keys(value).length
  );
}

function isRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length <= maxLength;
}

const keys = ["default_folder", "revision", "updated_at"] as const;
const responseKeys = [...keys, "request_id"] as const;

function isExportShape(value: unknown, withUpdatedAt: boolean): value is ExportSettings {
  const candidate = record(value);
  if (!candidate) return false;

  const expectedKeys = withUpdatedAt ? keys : keys.filter((key) => key !== "updated_at");
  if (!hasOnlyKeys(candidate, expectedKeys)) return false;

  return (
    isString(candidate.default_folder, EXPORT_SETTINGS_LIMITS.default_folder) &&
    isRevision(candidate.revision) &&
    (!withUpdatedAt || isString(candidate.updated_at, 64))
  );
}

export function isExportSettingsResponse(value: unknown): value is ExportSettingsResponse {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, responseKeys)) return false;
  return (
    isExportShape(
      {
        default_folder: candidate.default_folder,
        revision: candidate.revision,
        updated_at: candidate.updated_at,
      },
      true,
    ) && isString(candidate.request_id, 200)
  );
}

export function isUpdateExportSettingsRequest(
  value: unknown,
): value is UpdateExportSettingsRequest {
  return isExportShape(value, false);
}

function hasControlCharacters(value: string): boolean {
  return [...value].some((character) => {
    const codePoint = character.codePointAt(0) ?? 0;
    return codePoint <= 0x1f || codePoint === 0x7f;
  });
}

export function validateExportSettingsRequest(value: unknown): string | undefined {
  if (!isUpdateExportSettingsRequest(value)) {
    return "La configuración de exportes no es válida.";
  }
  if (hasControlCharacters(value.default_folder)) {
    return "La carpeta predeterminada contiene caracteres no permitidos.";
  }
  return undefined;
}
