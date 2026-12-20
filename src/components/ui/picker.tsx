"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Kbd, KbdPair } from "./kbd";
import { filterByLabel } from "./picker-filter";

export type PickerItem = {
  id: string;
  label: string;
  /** Keys shown on the right, e.g. ["G", "T"] or ["1"]. */
  keys?: readonly string[];
  /** Secondary text, right-aligned before the keys. */
  detail?: string;
  /** Current value: shows a check mark. */
  checked?: boolean;
  /** Small leading icon, e.g. an agent avatar. */
  icon?: ReactNode;
  tone?: "default" | "danger";
};

function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

export { SearchIcon };

/**
 * Keyboard-first menu in a dialog, modelled on restaurant-os `NavPalette` (and Linear's menus):
 * type to filter, ↑↓ to move, ↵ to pick, esc to close. With `numbered`, keys 1–9 pick the
 * n-th item directly. Mount it only while open; focus returns to the opener on close.
 */
export function Picker({
  label,
  heading,
  items,
  onSelect,
  onClose,
  numbered = false,
  initial = 0,
  fromQuery,
}: {
  /** Accessible name and input placeholder, e.g. "Set priority…". */
  label: string;
  /** Small caps heading above the list, e.g. "GO TO" or "T-12 · Fix login". */
  heading: string;
  items: PickerItem[];
  onSelect: (item: PickerItem) => void;
  onClose: () => void;
  numbered?: boolean;
  /** Item highlighted when the menu opens (e.g. the current value). */
  initial?: number;
  /** Extra item made from the typed text (e.g. "Create project …", a typed date), listed last. */
  fromQuery?: (query: string) => PickerItem | null;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(initial);
  const shown = useMemo(() => {
    const list = filterByLabel(items, query);
    const extra = query.trim() ? fromQuery?.(query) : null;
    return extra ? [...list, extra] : list;
  }, [items, query, fromQuery]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (opener?.isConnected && opener !== document.body) opener.focus();
    };
  }, []);

  function pick(index: number) {
    const item = shown[index];
    if (!item) return;
    onClose();
    onSelect(item);
  }

  const listId = "picker-list";

  return (
    <div className="fixed inset-0 z-palette">
      <button type="button" tabIndex={-1} aria-label="Close" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="absolute top-24 left-1/2 flex w-[min(100%-2rem,36rem)] -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevation-3"
        onKeyDown={(e) => {
          // keep page-level key handlers (e.g. Escape closing the ticket panel) out of the menu
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((v) => Math.min(v + 1, Math.max(shown.length - 1, 0)));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((v) => Math.max(v - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            pick(active);
          } else if (e.key === "Tab") {
            e.preventDefault(); // focus stays in the input
          } else if (numbered && /^[1-9]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            pick(Number(e.key) - 1);
          }
        }}
      >
        <div className="flex h-12 items-center gap-3 border-b border-border px-4">
          <SearchIcon className="size-4 shrink-0 text-fg-muted" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label={label}
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={shown[active] ? `picker-option-${active}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder={label}
            className="min-w-0 flex-1 bg-transparent text-lg leading-6 text-fg outline-none placeholder:text-fg-placeholder"
          />
          <span className="hidden md:contents">
            <Kbd>esc</Kbd>
          </span>
        </div>
        <div className="flex max-h-[60vh] flex-col overflow-y-auto p-1">
          <span className="truncate px-2 pt-2 pb-1 text-xs leading-4 font-medium tracking-wider text-fg-muted uppercase">{heading}</span>
          <div role="listbox" id={listId} className="flex flex-col">
            {shown.map((item, index) => (
              <button
                key={item.id}
                id={`picker-option-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === active}
                onMouseMove={() => setActive(index)}
                onClick={() => pick(index)}
                className={`flex h-11 items-center gap-2 rounded-[5px] px-2 md:h-8 ${index === active ? "bg-surface-hover" : ""}`}
              >
                <span className="w-4 shrink-0 text-center text-sm text-fg-secondary" aria-hidden>{item.checked ? "✓" : ""}</span>
                {item.icon && <span className="flex w-4 shrink-0 justify-center text-sm">{item.icon}</span>}
                <span className={`min-w-0 flex-1 truncate text-left text-base leading-5 ${item.tone === "danger" ? "text-danger" : "text-fg"}`}>
                  {item.label}
                </span>
                {item.detail && <span className="truncate text-sm leading-[18px] text-fg-muted">{item.detail}</span>}
                {item.keys && (
                  <span className="hidden md:contents">
                    <KbdPair keys={item.keys} />
                  </span>
                )}
              </button>
            ))}
          </div>
          <p role="status" className={shown.length === 0 ? "px-2 py-3 text-base leading-5 text-fg-muted" : "sr-only"}>
            {shown.length === 0 ? "No results" : ""}
          </p>
        </div>
        <div className="hidden h-8 items-center gap-4 border-t border-border bg-surface-secondary px-3 md:flex">
          <Hint keys="↑↓" label="move" />
          <Hint keys="↵" label="select" />
          {numbered && <Hint keys="1–9" label="pick" />}
          <Hint keys="esc" label="close" />
        </div>
      </div>
    </div>
  );
}

function Hint({ keys, label }: { keys: string; label: string }) {
  return (
    <span className="flex items-center gap-1">
      <Kbd>{keys}</Kbd>
      <span className="text-xs leading-4 text-fg-muted">{label}</span>
    </span>
  );
}
