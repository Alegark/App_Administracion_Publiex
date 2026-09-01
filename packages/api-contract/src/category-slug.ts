export function normalizeCategorySlug(value: string): string | null {
  return normalizeSlug(value, 200);
}

export function normalizeProductSlug(value: string): string | null {
  return normalizeSlug(value, 200);
}

function normalizeSlug(value: string, maxLength: number): string | null {
  const normalized = value
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, maxLength)
    .replace(/-+$/g, "");

  return normalized || null;
}
