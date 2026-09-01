/**
 * Contratos privados para plantillas de correo.
 *
 * Las plantillas solo describen contenido reutilizable para campañas en
 * borrador. El proveedor, el envío y las credenciales permanecen fuera de
 * esta superficie.
 */

export const MARKETING_TEMPLATES_ENDPOINT = "/api/v1/marketing/templates" as const;

export const MARKETING_TEMPLATE_LIMITS = {
  id: 200,
  name: 160,
  subject_template: 200,
  body_template: 20_000,
  max_items: 100,
} as const;

export interface MarketingTemplate {
  readonly id: string;
  readonly name: string;
  readonly subject_template: string;
  readonly body_template: string;
  readonly is_active: boolean;
  readonly revision: number;
  readonly created_at: string;
  readonly updated_at: string;
  readonly archived_at: string | null;
}

export interface CreateMarketingTemplateRequest {
  readonly name: string;
  readonly subject_template: string;
  readonly body_template: string;
  readonly is_active?: boolean;
}

export interface PatchMarketingTemplateRequest {
  readonly name?: string;
  readonly subject_template?: string;
  readonly body_template?: string;
  readonly is_active?: boolean;
}

export interface MarketingTemplateListResponse {
  readonly templates: readonly MarketingTemplate[];
  readonly request_id: string;
}

export interface MarketingTemplateResponse {
  readonly template: MarketingTemplate;
  readonly request_id: string;
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function hasOnlyKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const allowed = new Set(keys);
  return Object.keys(value).every((key) => allowed.has(key));
}

function text(
  value: unknown,
  maxLength: number,
  options: { readonly required?: boolean; readonly allowLineBreaks?: boolean } = {},
): value is string {
  if (
    typeof value !== "string" ||
    value.length > maxLength ||
    (options.required !== false && !value.trim())
  ) {
    return false;
  }
  return ![...value].some((character) => {
    const code = character.charCodeAt(0);
    if (code === 0x7f) return true;
    if (code > 0x1f) return false;
    return !options.allowLineBreaks || (code !== 0x09 && code !== 0x0a && code !== 0x0d);
  });
}

function nullableIsoDateTime(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
  return !Number.isNaN(Date.parse(value));
}

function revision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}

function template(value: unknown): value is MarketingTemplate {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, [
      "id",
      "name",
      "subject_template",
      "body_template",
      "is_active",
      "revision",
      "created_at",
      "updated_at",
      "archived_at",
    ]) &&
    text(candidate.id, MARKETING_TEMPLATE_LIMITS.id) &&
    text(candidate.name, MARKETING_TEMPLATE_LIMITS.name) &&
    text(candidate.subject_template, MARKETING_TEMPLATE_LIMITS.subject_template) &&
    text(candidate.body_template, MARKETING_TEMPLATE_LIMITS.body_template, {
      allowLineBreaks: true,
    }) &&
    typeof candidate.is_active === "boolean" &&
    revision(candidate.revision) &&
    text(candidate.created_at, 80) &&
    text(candidate.updated_at, 80) &&
    nullableIsoDateTime(candidate.archived_at),
  );
}

const createKeys = ["name", "subject_template", "body_template", "is_active"] as const;

export function isCreateMarketingTemplateRequest(
  value: unknown,
): value is CreateMarketingTemplateRequest {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, createKeys) &&
    text(candidate.name, MARKETING_TEMPLATE_LIMITS.name) &&
    text(candidate.subject_template, MARKETING_TEMPLATE_LIMITS.subject_template) &&
    text(candidate.body_template, MARKETING_TEMPLATE_LIMITS.body_template, {
      allowLineBreaks: true,
    }) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean"),
  );
}

export function isPatchMarketingTemplateRequest(
  value: unknown,
): value is PatchMarketingTemplateRequest {
  const candidate = record(value);
  if (!candidate || !hasOnlyKeys(candidate, createKeys) || Object.keys(candidate).length === 0) {
    return false;
  }
  return (
    (candidate.name === undefined || text(candidate.name, MARKETING_TEMPLATE_LIMITS.name)) &&
    (candidate.subject_template === undefined ||
      text(candidate.subject_template, MARKETING_TEMPLATE_LIMITS.subject_template)) &&
    (candidate.body_template === undefined ||
      text(candidate.body_template, MARKETING_TEMPLATE_LIMITS.body_template, {
        allowLineBreaks: true,
      })) &&
    (candidate.is_active === undefined || typeof candidate.is_active === "boolean")
  );
}

export function isMarketingTemplate(value: unknown): value is MarketingTemplate {
  return template(value);
}

export function isMarketingTemplateListResponse(
  value: unknown,
): value is MarketingTemplateListResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["templates", "request_id"]) &&
    Array.isArray(candidate.templates) &&
    candidate.templates.length <= MARKETING_TEMPLATE_LIMITS.max_items &&
    candidate.templates.every(template) &&
    text(candidate.request_id, 200),
  );
}

export function isMarketingTemplateResponse(value: unknown): value is MarketingTemplateResponse {
  const candidate = record(value);
  return Boolean(
    candidate &&
    hasOnlyKeys(candidate, ["template", "request_id"]) &&
    template(candidate.template) &&
    text(candidate.request_id, 200),
  );
}

export function marketingTemplateEndpoint(id: string): string {
  return `${MARKETING_TEMPLATES_ENDPOINT}/${encodeURIComponent(id)}`;
}
