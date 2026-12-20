// Sidebar navigation. One entry per module, at the same level; a module's pages are its children.
// Removing a module = removing its entry here (AGENTS.md §0.3 removability test).
// Core pages (not modules) live in SYSTEM_NAV, below the modules.
//
// Keyboard navigation (same model as restaurant-os):
//   ⌘K / Ctrl+K   open the "Search or go to…" palette
//   G then letter go to a module (its `letter`)
//   G then 1–9    go to a page of the current module (its `shortcut`)

export type NavPage = {
  label: string;
  href: string;
  /** Extra query params that must match for this page to be active (e.g. a view of the same route). */
  match?: Record<string, string>;
  /** `G <shortcut>` jumps here while inside the module. */
  shortcut?: number;
};

export type NavModule = {
  key: string;
  label: string;
  /** Where clicking the module goes: its first page. */
  href: string;
  /** Path prefixes owned by the module, for the active state. "/" matches only "/". */
  paths: string[];
  /** Sub-pages; shown under the module when it is active. Omit for a single-page module. */
  pages?: NavPage[];
  /** Shown greyed out with a "Soon" tag, not clickable. */
  soon?: boolean;
  /** `G <letter>` jumps to the module. One uppercase letter, unique across the nav. */
  letter?: string;
};

export const MODULE_NAV: NavModule[] = [
  {
    key: "tasks",
    label: "Tasks",
    href: "/",
    paths: ["/", "/tickets"],
    letter: "T",
    pages: [
      { label: "List", href: "/", shortcut: 1 },
      { label: "Board", href: "/?view=board", match: { view: "board" }, shortcut: 2 },
    ],
  },
  { key: "notes", label: "Notes", href: "/notes", paths: ["/notes"], letter: "N" },
  { key: "finance", label: "Finance", href: "/finance", paths: ["/finance"], soon: true },
];

export const SYSTEM_NAV: NavModule[] = [
  { key: "agents", label: "Agents & tokens", href: "/agents", paths: ["/agents"], letter: "A" },
];

/** Milliseconds `G` stays armed waiting for the second key. */
export const GO_SEQUENCE_MS = 1200;

const ALL_NAV = [...MODULE_NAV, ...SYSTEM_NAV];

export function moduleActive(m: NavModule, pathname: string) {
  return m.paths.some((p) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)));
}

/** The module the pathname belongs to, if any. */
export function currentNavModule(pathname: string): NavModule | null {
  return ALL_NAV.find((m) => !m.soon && moduleActive(m, pathname)) ?? null;
}

/** Resolves the key pressed after `G`. Returns the href to go to, or null for a no-op. */
export function resolveGoKey(key: string, pathname: string): string | null {
  const letter = key.toUpperCase();
  const target = ALL_NAV.find((m) => !m.soon && m.letter === letter);
  if (target) return target.href;
  if (/^[1-9]$/.test(key)) {
    const page = currentNavModule(pathname)?.pages?.find((p) => p.shortcut === Number(key));
    return page?.href ?? null;
  }
  return null;
}

export type PaletteItem = {
  id: string;
  label: string;
  href: string;
  /** Shortcut shown on the row, e.g. ["G", "T"]. */
  keys?: [string, string];
};

/**
 * Every reachable page, in nav order. Module homes show `G <letter>`; pages of the
 * current module show `G <n>` (other modules' page numbers would not work from here).
 */
export function paletteItems(pathname: string): PaletteItem[] {
  const current = currentNavModule(pathname);
  const items: PaletteItem[] = [];
  for (const m of ALL_NAV) {
    if (m.soon) continue;
    const home: [string, string] | undefined = m.letter ? ["G", m.letter] : undefined;
    if (!m.pages) {
      items.push({ id: m.key, label: m.label, href: m.href, keys: home });
      continue;
    }
    for (const p of m.pages) {
      const isHome = p.href === m.href;
      const keys: [string, string] | undefined = isHome
        ? home
        : m === current && p.shortcut
          ? ["G", String(p.shortcut)]
          : undefined;
      items.push({ id: `${m.key}-${p.href}`, label: `${m.label} · ${p.label}`, href: p.href, keys });
    }
  }
  return items;
}

/** Case-insensitive substring filter on the label (every word must match). */
export function filterPalette(items: PaletteItem[], query: string): PaletteItem[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((i) => words.every((w) => i.label.toLowerCase().includes(w)));
}

/** True when a key event comes from a field the user is typing in. */
export function isTypingTarget(target: EventTarget | null) {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  return Boolean(target.closest("[contenteditable='true'], [role='textbox']"));
}
