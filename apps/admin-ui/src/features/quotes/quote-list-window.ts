export const QUOTE_RECENT_WINDOW_DAYS = 30 as const;

export function quoteCreatedFrom(now = new Date()): string {
  return new Date(now.getTime() - QUOTE_RECENT_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString();
}
