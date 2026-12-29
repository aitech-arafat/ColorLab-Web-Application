/**
 * Reference Badge Extension — Isolated Non-Production Backend Contract
 * Demonstrates typed integration without modifying ColorLab core files.
 */
export function formatReferenceBadgeLabel(label: string, enabled: boolean): string {
  if (!enabled) return '';
  return `[Badge] ${label.trim()}`;
}
