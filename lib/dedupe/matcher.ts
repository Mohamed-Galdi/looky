// Normalizes a title for dedup: lowercase, trim, collapse internal whitespace,
// strip trailing punctuation. See Architecture spec §5 step 1.
export function normalizeTitle(title: string): string {
  return title
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[\s.,;:!?…]+$/g, "");
}
