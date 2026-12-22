/**
 * Text a PC read out of its registry or a game's files, made safe to store.
 *
 * Some installers write names with a NUL in or after them. Postgres cannot
 * store one, and a single such name used to cost the PC its whole game list.
 * What follows a NUL is leftover memory, so the text ends there.
 */
export function cleanReported(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .split("\u0000")[0]
    .replace(/[\u0001-\u001f\u007f]/g, " ")
    // Half of a surrogate pair is not text either, and is refused the same way.
    .replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "")
    .trim();
  return text.length === 0 || text.length > max ? null : text;
}
