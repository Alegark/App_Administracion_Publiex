const E164_V1 = /^\+[1-9]\d{7,14}$/;
const ALLOWED_INPUT = /^\+?[\d\s()-]+$/;

export function normalizeCustomerPhone(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed || !ALLOWED_INPUT.test(trimmed)) return undefined;
  const compact = trimmed.replace(/[\s()-]/g, "");
  const canonical = compact.startsWith("+")
    ? compact
    : compact.startsWith("0")
      ? `+58${compact.slice(1)}`
      : compact.startsWith("58")
        ? `+${compact}`
        : undefined;
  return canonical && E164_V1.test(canonical) ? canonical : undefined;
}
