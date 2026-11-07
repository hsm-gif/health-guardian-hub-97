// Text typed in a search box, made safe for a PostgREST .or() / .ilike()
// filter: only letters, digits, spaces, apostrophes, hyphens and "+" (phone
// numbers). Commas, parentheses, "*" or "%" would break the filter or change
// its meaning (P5 / A3, and the filter injection fixed in P1).
export const filterText = (v: string): string =>
  v
    .replace(/[^\p{L}\p{N} '+-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

/** Rows shown by a search list before the user types (P5 / A3). */
export const SEARCH_PAGE = 50;
