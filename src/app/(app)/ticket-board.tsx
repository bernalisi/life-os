"use client";

import { startTransition, useOptimistic, useState, type DragEvent, type ReactNode } from "react";
import type { TicketStatus } from "@/db/schema";
import { moveTicketAction } from "./actions";

/** Custom drag type so columns only react to tickets, not to dragged text or files. */
const DRAG_TYPE = "application/x-life-os-ticket";

export type BoardColumn = { status: TicketStatus; label: string };
/** A card rendered on the server; the board only moves it between columns. */
export type BoardCard = { id: string; ref: string; status: TicketStatus; node: ReactNode };

export function TicketBoard({ columns, cards }: { columns: BoardColumn[]; cards: BoardCard[] }) {
  const [optimisticCards, moveCard] = useOptimistic(cards, (current, move: { id: string; status: TicketStatus }) =>
    current.map((c) => (c.id === move.id ? { ...c, status: move.status } : c)),
  );
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<TicketStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  function drop(status: TicketStatus, e: DragEvent) {
    e.preventDefault();
    setOver(null);
    setDragging(null);
    const id = e.dataTransfer.getData(DRAG_TYPE);
    const card = optimisticCards.find((c) => c.id === id);
    if (!card || card.status === status) return;
    setError(null);
    startTransition(async () => {
      moveCard({ id, status });
      const res = await moveTicketAction(card.ref, status);
      if (res.error) setError(`${card.ref}: ${res.error}`);
    });
  }

  return (
    <div className="space-y-2">
      {error && <p className="rounded-md bg-danger-surface px-3 py-2 text-sm text-danger">{error}</p>}
      <div className="grid gap-3 md:grid-cols-5">
        {columns.map((col) => {
          const items = optimisticCards.filter((c) => c.status === col.status);
          const isOver = over === col.status;
          return (
            <section
              key={col.status}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== col.status) setOver(col.status);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null);
              }}
              onDrop={(e) => drop(col.status, e)}
              className={`min-h-40 rounded-xl bg-surface-tertiary p-2 transition-shadow ${isOver ? "ring-2 ring-border-strong" : ""}`}
            >
              <h2 className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-fg-muted">
                {col.label} <span>{items.length}</span>
              </h2>
              <div className="space-y-2">
                {items.map((c) => (
                  <div
                    key={c.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_TYPE, c.id);
                      e.dataTransfer.setData("text/plain", c.ref);
                      e.dataTransfer.effectAllowed = "move";
                      setDragging(c.id);
                    }}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                    className={`cursor-grab active:cursor-grabbing ${dragging === c.id ? "opacity-50" : ""}`}
                  >
                    {c.node}
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
