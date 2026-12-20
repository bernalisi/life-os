"use client";

import { useEffect, useRef } from "react";
import { Kbd } from "@/components/ui/kbd";
import { SHORTCUTS } from "./shortcuts";

/** `?` dialog listing every keyboard shortcut. Mount only while open. */
export function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <div className="fixed inset-0 z-palette">
      <button type="button" tabIndex={-1} aria-label="Close" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape" || e.key === "?") {
            e.preventDefault();
            onClose();
          }
        }}
        className="absolute top-16 left-1/2 flex max-h-[calc(100vh-6rem)] w-[min(100%-2rem,32rem)] -translate-x-1/2 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-elevation-3 outline-none"
      >
        <div className="flex h-12 items-center border-b border-border px-4">
          <h2 className="flex-1 text-md font-semibold text-fg">Keyboard shortcuts</h2>
          <Kbd>esc</Kbd>
        </div>
        <div className="space-y-4 overflow-y-auto p-4">
          {SHORTCUTS.map((g) => (
            <section key={g.title}>
              <h3 className="label">{g.title}</h3>
              <ul>
                {g.items.map((s) => (
                  <li key={s.label} className="flex items-center gap-2 py-1 text-base text-fg">
                    <span className="flex-1">{s.label}</span>
                    <span className="flex items-center gap-1" aria-label={s.keys.join(" ")}>
                      {s.keys.map((k) => <Kbd key={k}>{k}</Kbd>)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
