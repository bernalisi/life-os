/** Case-insensitive filter: every word of the query must appear in the label. */
export function filterByLabel<T extends { label: string }>(items: T[], query: string): T[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => words.every((w) => i.label.toLowerCase().includes(w)));
}
