export type TextPart = { text: string; match: boolean };

/** Words of a query, lowercased, without punctuation-only pieces. */
export function queryTerms(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[\s,.;:!?()[\]{}"'`]+/)
    .filter((t) => t.length > 0);
}

function escape(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Splits `text` into matching and non-matching parts, for `<mark>`. */
export function highlight(text: string, terms: string[]): TextPart[] {
  if (terms.length === 0 || !text) return [{ text, match: false }];
  // Longest first, so "setup" wins over "set".
  const pattern = new RegExp(
    `(${[...terms].sort((a, b) => b.length - a.length).map(escape).join("|")})`,
    "gi"
  );
  const parts: TextPart[] = [];
  let last = 0;
  for (const m of text.matchAll(pattern)) {
    const start = m.index ?? 0;
    if (start > last) parts.push({ text: text.slice(last, start), match: false });
    parts.push({ text: m[0], match: true });
    last = start + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), match: false });
  return parts;
}

/**
 * About `length` characters of `text` around the first matching term,
 * on word boundaries, with "…" where it was cut.
 */
export function excerpt(text: string, terms: string[], length = 160): string {
  if (text.length <= length) return text;
  const lower = text.toLowerCase();
  const first = Math.min(
    ...terms.map((t) => lower.indexOf(t)).filter((i) => i >= 0),
    Number.POSITIVE_INFINITY
  );
  const anchor = Number.isFinite(first) ? first : 0;
  let start = Math.max(0, anchor - Math.floor(length / 3));
  let end = Math.min(text.length, start + length);
  start = Math.max(0, end - length);
  if (start > 0) {
    const space = text.indexOf(" ", start);
    if (space !== -1 && space < anchor) start = space + 1;
  }
  if (end < text.length) {
    const space = text.lastIndexOf(" ", end);
    if (space > start) end = space;
  }
  return `${start > 0 ? "…" : ""}${text.slice(start, end)}${end < text.length ? "…" : ""}`;
}
