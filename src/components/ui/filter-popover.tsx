"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { SearchIcon } from "./picker";
import { filterByLabel } from "./picker-filter";

export type FilterOption = {
  value: string;
  label: string;
  /** Secondary text, right-aligned (e.g. a team or a handle). */
  detail?: string;
  icon?: ReactNode;
};

export type FilterSection = { id: string; title: string; options: FilterOption[] };

/** Selected values per section id. */
export type FilterValue = Record<string, string[]>;

const svg = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function FilterIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  );
}

function CloseIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

function ChevronIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="m6 15 6-6 6 6" />
    </svg>
  );
}

function TrashIcon({ className = "size-4" }: { className?: string }) {
  return (
    <svg {...svg} className={className}>
      <path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" />
    </svg>
  );
}

const count = (v: FilterValue) => Object.values(v).reduce((n, xs) => n + xs.length, 0);

/**
 * Filter button with a popover of checkbox sections, modelled on restaurant-os's planning filters:
 * search the options, tick any number per section, then "Apply filters" (or "Clear all").
 * Nothing changes until Apply; Escape or a click outside discards the draft.
 */
export function FilterPopover({
  sections,
  value,
  onApply,
  searchPlaceholder = "Search…",
  label = "Filters",
}: {
  sections: FilterSection[];
  value: FilterValue;
  onApply: (value: FilterValue) => void;
  searchPlaceholder?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<FilterValue>(value);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const titleId = useId();
  const active = count(value);

  function show() {
    setDraft(value);
    setQuery("");
    setOpen(true);
  }
  function close(refocus = true) {
    setOpen(false);
    if (refocus) buttonRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const shown = useMemo(
    () => sections.map((s) => ({ ...s, options: filterByLabel(s.options, query) })).filter((s) => s.options.length),
    [sections, query],
  );

  function toggle(section: string, v: string) {
    setDraft((d) => {
      const cur = d[section] ?? [];
      return { ...d, [section]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] };
    });
  }

  function apply(next: FilterValue) {
    onApply(next);
    close();
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label={active ? `${label} (${active} active)` : label}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => (open ? close() : show())}
        className={`group relative inline-flex size-8 items-center justify-center rounded-md border text-fg-secondary hover:bg-surface-hover hover:text-fg ${
          open || active ? "border-border-strong bg-surface-hover text-fg" : "border-transparent"
        }`}
      >
        <FilterIcon />
        {active > 0 && (
          <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-solid px-1 text-2xs font-medium text-solid-fg">
            {active}
          </span>
        )}
        {!open && (
          <span
            role="tooltip"
            className="pointer-events-none absolute top-full left-1/2 z-dialog mt-1.5 hidden -translate-x-1/2 rounded-md bg-surface-inverse px-2 py-1 text-xs whitespace-nowrap text-fg-inverse group-hover:block group-focus-visible:block"
          >
            {label}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-labelledby={titleId}
          data-state="open"
          className="animate-pop fixed inset-x-4 top-20 z-dialog flex max-h-[calc(100dvh-6rem)] sm:absolute sm:inset-x-auto sm:top-full sm:left-0 sm:mt-2 sm:max-h-[min(36rem,80vh)] sm:w-md flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevation-3"
          onKeyDown={(e) => {
            // keep page-level shortcuts (and Escape closing the ticket panel) out of the popover
            e.stopPropagation();
            if (e.key === "Escape") {
              e.preventDefault();
              close();
            }
          }}
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <h2 id={titleId} className="text-base font-semibold text-fg">{label}</h2>
            <button type="button" aria-label="Close" onClick={() => close()} className="rounded-md p-1 text-fg-muted hover:bg-surface-hover hover:text-fg">
              <CloseIcon />
            </button>
          </div>

          <div className="border-b border-border p-3">
            <label className="flex items-center gap-2 rounded-md border border-border-strong bg-surface px-2.5 py-1.5 focus-within:border-border-focus">
              <SearchIcon className="size-4 shrink-0 text-fg-muted" />
              <input
                ref={searchRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label="Search filters"
                className="min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-placeholder"
              />
            </label>
          </div>

          <div className="flex-1 overflow-y-auto">
            {shown.length === 0 && <p className="px-4 py-3 text-base text-fg-muted">No results</p>}
            {shown.map((s) => {
              const isCollapsed = collapsed[s.id] && !query;
              return (
                <section key={s.id} className="border-b border-border last:border-b-0">
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => setCollapsed((c) => ({ ...c, [s.id]: !c[s.id] }))}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-base font-medium text-fg hover:bg-surface-hover"
                  >
                    {s.title}
                    <ChevronIcon className={`size-4 text-fg-muted transition-transform ${isCollapsed ? "rotate-180" : ""}`} />
                  </button>
                  {!isCollapsed && (
                    <div className="px-2 pb-2">
                      {s.options.map((o) => (
                        <label
                          key={o.value}
                          className="flex h-9 items-center gap-3 rounded-md px-2 text-base text-fg hover:bg-surface-hover"
                        >
                          <input
                            type="checkbox"
                            checked={(draft[s.id] ?? []).includes(o.value)}
                            onChange={() => toggle(s.id, o.value)}
                            className="size-4 shrink-0 accent-solid"
                          />
                          {o.icon && <span className="flex w-4 shrink-0 justify-center">{o.icon}</span>}
                          <span className="min-w-0 flex-1 truncate">{o.label}</span>
                          {o.detail && <span className="truncate text-sm text-fg-muted">{o.detail}</span>}
                        </label>
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>

          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <button
              type="button"
              onClick={() => apply({})}
              className="inline-flex items-center gap-1.5 rounded-md px-1 py-1 text-sm font-medium text-danger hover:text-danger-hover"
            >
              <TrashIcon />
              Clear all
            </button>
            <button type="button" onClick={() => apply(draft)} className="btn">
              Apply filters
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
