"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Arrow-key navigation between tickets while the side panel is open.
 * `columns` holds ticket refs in display order: one column for the list view, one per status in
 * the board view. ↑/↓ move within a column; ←/→ move to the neighbouring column on the board and
 * to the previous/next ticket in the list. `hrefs` maps each ref to the URL that opens it.
 */
export function TicketKeyNav({ open, columns, hrefs }: { open: string; columns: string[][]; hrefs: Record<string, string> }) {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName))) return;

      const next = neighbour(columns, open, e.key);
      if (!next) return;
      e.preventDefault();
      router.replace(hrefs[next], { scroll: false });
      document.querySelector(`[data-ticket-ref="${next}"]`)?.scrollIntoView({ block: "nearest" });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, columns, hrefs, router]);
  return null;
}

function neighbour(columns: string[][], ref: string, key: string): string | undefined {
  const col = columns.findIndex((c) => c.includes(ref));
  if (col < 0) return undefined;
  const row = columns[col].indexOf(ref);

  // List view: a single column, so every arrow walks it.
  if (columns.length === 1) {
    const step = key === "ArrowUp" || key === "ArrowLeft" ? -1 : 1;
    return columns[0][row + step];
  }
  if (key === "ArrowUp") return columns[col][row - 1];
  if (key === "ArrowDown") return columns[col][row + 1];
  // Board view: jump to the nearest non-empty column, keeping the row where possible.
  const dir = key === "ArrowLeft" ? -1 : 1;
  for (let c = col + dir; c >= 0 && c < columns.length; c += dir) {
    if (columns[c].length) return columns[c][Math.min(row, columns[c].length - 1)];
  }
  return undefined;
}
