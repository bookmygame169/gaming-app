/** Search text made safe for a PostgREST filter, where brackets and commas are syntax. */
export function sanitizeSearchTerm(search: string): string {
  return search.replace(/[(),]/g, " ").replace(/\s+/g, " ").trim();
}
