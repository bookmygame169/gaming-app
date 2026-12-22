/** Only the fields a request is allowed to set; anything else in it is ignored. */
export function pickFields(updates: Record<string, unknown>, allowed: Set<string>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(updates || {}).filter(([key]) => allowed.has(key)));
}
