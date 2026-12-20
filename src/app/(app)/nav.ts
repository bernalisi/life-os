// Sidebar navigation. One entry per module, at the same level; a module's pages are its children.
// Removing a module = removing its entry here (AGENTS.md §0.3 removability test).
// Core pages (not modules) live in SYSTEM_NAV, below the modules.

export type NavPage = {
  label: string;
  href: string;
  /** Extra query params that must match for this page to be active (e.g. a view of the same route). */
  match?: Record<string, string>;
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
};

export const MODULE_NAV: NavModule[] = [
  {
    key: "tasks",
    label: "Tasks",
    href: "/",
    paths: ["/", "/tickets"],
    pages: [
      { label: "List", href: "/" },
      { label: "Board", href: "/?view=board", match: { view: "board" } },
    ],
  },
  { key: "notes", label: "Notes", href: "/notes", paths: ["/notes"] },
  { key: "finance", label: "Finance", href: "/finance", paths: ["/finance"], soon: true },
];

export const SYSTEM_NAV: NavModule[] = [
  { key: "agents", label: "Agents & tokens", href: "/agents", paths: ["/agents"] },
];

/** Cookie that remembers whether the desktop sidebar is collapsed ("[" toggles it); read by the layout. */
export const SIDEBAR_COOKIE = "sidebar";
