"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ActorIcon, UNAVAILABLE_LABEL, type Provider } from "./actor-icon";

export type ActorOption = {
  /** Form value, usually the actor's handle; "" for the empty choice (Anyone / Unassigned). */
  value: string;
  label: string;
  /** Muted text after the label, e.g. the adapter. */
  detail?: string;
  /** Omit for the empty choice: it gets no icon. */
  kind?: "human" | "agent";
  provider?: Provider | null;
  unavailable?: boolean;
};

/**
 * Drop-in for an actor `<select>`: native options cannot show the agents' marks, so this is a
 * button + listbox that posts its value through a hidden input. With `autoSubmit`, picking a
 * value submits the enclosing form (filters apply at once).
 */
export function ActorSelect({
  name,
  options,
  defaultValue = "",
  autoSubmit = false,
  className = "",
  label,
}: {
  name: string;
  options: ActorOption[];
  defaultValue?: string;
  autoSubmit?: boolean;
  className?: string;
  /** Accessible name of the button. */
  label: string;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function show() {
    setActive(Math.max(options.findIndex((o) => o.value === value), 0));
    setOpen(true);
  }

  function pick(o: ActorOption | undefined) {
    if (!o) return;
    setOpen(false);
    buttonRef.current?.focus();
    if (o.value === value) return;
    setValue(o.value);
    if (inputRef.current) inputRef.current.value = o.value; // before submit: state lands after
    if (autoSubmit) inputRef.current?.form?.requestSubmit();
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <input ref={inputRef} type="hidden" name={name} value={value} />
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={(e) => {
          if (!open) {
            if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
              e.preventDefault();
              show();
            }
            return;
          }
          if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation(); // don't also close the ticket panel
            setOpen(false);
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((v) => Math.min(v + 1, options.length - 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((v) => Math.max(v - 1, 0));
          } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pick(options[active]);
          } else if (e.key === "Tab") {
            setOpen(false);
          }
        }}
        className="input flex items-center gap-2 text-left"
      >
        <OptionContent option={current} />
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className="ml-auto size-3.5 shrink-0 text-fg-muted">
          <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute top-full left-0 z-dialog mt-1 flex max-h-72 min-w-full flex-col overflow-y-auto rounded-md border border-border bg-surface p-1 shadow-elevation-2"
        >
          {options.map((o, i) => (
            <div
              key={o.value || "_empty"}
              role="option"
              aria-selected={o.value === value}
              onPointerMove={() => setActive(i)}
              onClick={() => pick(o)}
              className={`flex h-8 cursor-default items-center gap-2 rounded-[5px] px-2 text-sm whitespace-nowrap ${i === active ? "bg-surface-hover" : ""}`}
            >
              <span className="w-3 shrink-0 text-center text-xs text-fg-secondary" aria-hidden>{o.value === value ? "✓" : ""}</span>
              <OptionContent option={o} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function OptionContent({ option: o }: { option: ActorOption }) {
  return (
    <span className="flex min-w-0 items-center gap-2" title={o.unavailable ? `${o.label}: ${UNAVAILABLE_LABEL}` : undefined}>
      {o.kind && (
        <span className="flex w-4 shrink-0 justify-center text-sm">
          <ActorIcon actor={{ kind: o.kind }} provider={o.provider ?? null} />
        </span>
      )}
      <span className="truncate">{o.label}</span>
      {o.detail && <span className="truncate text-fg-muted">{o.detail}</span>}
      {o.unavailable && <span className="truncate text-xs text-fg-muted">· {UNAVAILABLE_LABEL}</span>}
    </span>
  );
}
