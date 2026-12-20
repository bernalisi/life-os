"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Kbd, KbdPair } from "@/components/ui/kbd";
import { filterPalette, paletteItems } from "./nav";

export function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

/** "Search or go to…" palette (⌘K), modelled on restaurant-os `NavPalette`. Mount only while open. */
export function CommandPalette({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const items = useMemo(() => filterPalette(paletteItems(pathname), query), [pathname, query]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inputRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  function run(index: number) {
    const item = items[index];
    if (!item) return;
    onClose();
    router.push(item.href);
  }

  const listId = "command-palette-list";

  return (
    <div className="fixed inset-0 z-palette">
      <button type="button" tabIndex={-1} aria-label="Close" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search or go to…"
        className="absolute top-24 left-1/2 flex w-[min(100%-2rem,36rem)] -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevation-3"
        onKeyDown={(e) => {
          // keep page-level key handlers (e.g. Escape closing the ticket panel) out of the palette
          e.stopPropagation();
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((v) => Math.min(v + 1, Math.max(items.length - 1, 0)));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((v) => Math.max(v - 1, 0));
          } else if (e.key === "Enter") {
            e.preventDefault();
            run(active);
          } else if (e.key === "Tab") {
            e.preventDefault(); // focus stays in the input
          }
        }}
      >
        <div className="flex h-12 items-center gap-3 border-b border-border px-4">
          <SearchIcon className="size-4 shrink-0 text-fg-muted" />
          <input
            ref={inputRef}
            role="combobox"
            aria-label="Search or go to…"
            aria-expanded
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={items[active] ? `command-palette-option-${active}` : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder="Search or go to…"
            className="min-w-0 flex-1 bg-transparent text-lg leading-6 text-fg outline-none placeholder:text-fg-placeholder"
          />
          <span className="hidden md:contents">
            <Kbd>esc</Kbd>
          </span>
        </div>
        <div className="flex flex-col p-1">
          <span className="px-2 pt-2 pb-1 text-xs leading-4 font-medium tracking-wider text-fg-muted">GO TO</span>
          <div role="listbox" id={listId} className="flex flex-col">
            {items.map((item, index) => (
              <button
                key={item.id}
                id={`command-palette-option-${index}`}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={index === active}
                onMouseMove={() => setActive(index)}
                onClick={() => run(index)}
                className={`flex h-11 items-center gap-2 rounded-[5px] px-2 md:h-8 ${index === active ? "bg-surface-hover" : ""}`}
              >
                <span className="min-w-0 flex-1 truncate text-left text-base leading-5 text-fg">{item.label}</span>
                {item.keys && (
                  <span className="hidden md:contents">
                    <KbdPair keys={item.keys} />
                  </span>
                )}
              </button>
            ))}
          </div>
          <p role="status" className={items.length === 0 ? "px-2 py-3 text-base leading-5 text-fg-muted" : "sr-only"}>
            {items.length === 0 ? "No results" : ""}
          </p>
        </div>
        <div className="hidden h-8 items-center gap-4 border-t border-border bg-surface-secondary px-3 md:flex">
          <Hint keys="↑↓" label="move" />
          <Hint keys="↵" label="open" />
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
