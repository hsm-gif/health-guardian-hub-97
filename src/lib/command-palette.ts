// É7 / 4.5 — Search (Ctrl/⌘ K): entries built from the role's own menu, so
// the palette never offers a page the role cannot open. Pure, tested in
// tests/unit/command-palette.test.mjs.
import type { NavItem, NavSection } from "@/lib/navigation";

export type PaletteEntry = NavItem & { section: string; key: string };

/** Menu items of the role, once each (same page and tab), in menu order. */
export function paletteEntries(sections: NavSection[]): PaletteEntry[] {
  const seen = new Set<string>();
  const out: PaletteEntry[] = [];
  for (const s of sections) {
    for (const item of s.items) {
      const key = item.to + (item.search ? "?" + new URLSearchParams(item.search).toString() : "");
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...item, section: s.label, key });
    }
  }
  return out;
}

/** True when the keyboard event opens the palette (Ctrl+K, ⌘K). */
export function isPaletteShortcut(e: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}) {
  return e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey) && !e.altKey;
}

/** Patient search needs at least two characters; % and _ are literal. */
export function patientSearchPattern(query: string): string | null {
  const q = query.trim();
  if (q.length < 2) return null;
  return `%${q.replace(/[\\%_]/g, (c) => "\\" + c)}%`;
}
