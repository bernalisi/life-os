"use client";

import { ActorIcon, isAvailableProvider, UNAVAILABLE_LABEL, type Provider } from "@/components/actor-icon";
import { startTransition, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Priority, TicketStatus } from "@/db/schema";
import { PRIORITY_OPTION, STATUS_LABEL } from "@/components/badges";
import { Picker, type PickerItem } from "@/components/ui/picker";
import { deleteTicketAction, quickUpdateTicketAction, type TicketChange } from "../actions";
import { isTypingTarget } from "../nav";
import { dueOptions } from "../shortcuts";

export type ShortcutTicket = {
  title: string;
  priority: Priority;
  status: TicketStatus;
  assignee: string | null;
  due: string | null;
};
export type ShortcutPerson = { handle: string; name: string; agent: boolean; provider?: Provider | null };

type Menu = { kind: "priority" | "status" | "assign" | "due" | "delete"; ref: string };

const ROW = "[data-ticket-ref]";
const rows = () => [...document.querySelectorAll<HTMLElement>(ROW)];
const rowFor = (ref: string) => document.querySelector<HTMLElement>(`[data-ticket-ref="${CSS.escape(ref)}"]`);

/**
 * Linear/Todoist-style shortcuts on tickets. The target is the open ticket (side panel or
 * page), else the selected row: hovered with the mouse or moved to with J/K.
 * Rows opt in with `data-ticket-ref="T-12"`; the selected one gets `data-selected`.
 */
export function TicketShortcuts({
  tickets,
  people,
  openRef = null,
  afterDeleteHref,
}: {
  tickets: Record<string, ShortcutTicket>;
  people: ShortcutPerson[];
  /** Ticket shown in the panel / page: shortcuts act on it first. */
  openRef?: string | null;
  /** Where to go after deleting the open ticket. */
  afterDeleteHref: string;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState<string | null>(null);

  // hover / focus selects a row, like Todoist
  useEffect(() => {
    const pick = (e: Event) => {
      const el = (e.target as Element | null)?.closest?.(ROW) as HTMLElement | null;
      if (el?.dataset.ticketRef) setSelected(el.dataset.ticketRef);
    };
    document.addEventListener("mouseover", pick);
    document.addEventListener("focusin", pick);
    return () => {
      document.removeEventListener("mouseover", pick);
      document.removeEventListener("focusin", pick);
    };
  }, []);

  // reflect the selection on the rows
  useEffect(() => {
    for (const el of document.querySelectorAll("[data-selected]")) el.removeAttribute("data-selected");
    if (selected) rowFor(selected)?.setAttribute("data-selected", "");
  });

  const move = useCallback(
    (dir: 1 | -1) => {
      const list = rows();
      if (list.length === 0) return;
      const from = openRef ?? selected;
      const i = list.findIndex((el) => el.dataset.ticketRef === from);
      const next = list[i < 0 ? (dir === 1 ? 0 : list.length - 1) : Math.min(Math.max(i + dir, 0), list.length - 1)];
      setSelected(next.dataset.ticketRef ?? null);
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: "nearest" });
      if (openRef) next.click(); // with a ticket open, J/K walk through tickets in the panel
    },
    [openRef, selected],
  );

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.repeat || e.isComposing || menu) return;
      // Escape leaves a field (e.g. the new-ticket title after C) so the shortcuts work again;
      // with a ticket open, CloseOnEscape does this.
      if (e.key === "Escape" && !openRef && isTypingTarget(e.target) && e.target instanceof HTMLElement) {
        e.target.blur();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const target = openRef ?? selected;

      if (key === "j" || key === "ArrowDown" || key === "k" || key === "ArrowUp") {
        // with the side panel open, arrows belong to TicketKeyNav (board-aware); J/K still walk the rows
        if (openRef && key.startsWith("Arrow")) return;
        if (!openRef && rows().length === 0) return;
        e.preventDefault();
        move(key === "j" || key === "ArrowDown" ? 1 : -1);
        return;
      }
      if ((key === "Enter" || key === "o") && !openRef && selected) {
        const el = rowFor(selected);
        if (!el || (key === "Enter" && document.activeElement === el)) return; // a focused link opens itself
        e.preventDefault();
        el.click();
        return;
      }
      if (key === "Escape" && !openRef && selected) {
        setSelected(null);
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
        return;
      }
      const kind = ({ p: "priority", s: "status", a: "assign", t: "due", d: "delete" } as const)[key as "p"];
      if (kind && target && tickets[target]) {
        e.preventDefault();
        setMenu({ kind, ref: target });
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu, move, openRef, selected, tickets]);

  function apply(ref: string, change: TicketChange) {
    setError(null);
    startTransition(async () => {
      const res = await quickUpdateTicketAction(ref, change);
      if (res.error) setError(`${ref}: ${res.error}`);
    });
  }

  function remove(ref: string) {
    setError(null);
    startTransition(async () => {
      const res = await deleteTicketAction(ref);
      if (res.error) return setError(`${ref}: ${res.error}`);
      setSelected(null);
      if (ref === openRef) router.push(afterDeleteHref, { scroll: false });
    });
  }

  const t = menu ? tickets[menu.ref] : null;
  const heading = menu && t ? `${menu.ref} · ${t.title}` : "";
  const close = () => setMenu(null);
  let picker: React.ReactNode = null;

  if (menu && t) {
    const index = (items: PickerItem[]) => Math.max(items.findIndex((i) => i.checked), 0);
    if (menu.kind === "priority") {
      const items: PickerItem[] = (Object.keys(PRIORITY_OPTION) as Priority[]).map((p, i) => ({
        id: p,
        label: PRIORITY_OPTION[p],
        keys: [String(i + 1)],
        checked: p === t.priority,
      }));
      picker = (
        <Picker label="Set priority…" heading={heading} items={items} numbered initial={index(items)} onClose={close}
          onSelect={(i) => apply(menu.ref, { kind: "priority", priority: i.id as Priority })} />
      );
    } else if (menu.kind === "status") {
      const items: PickerItem[] = (Object.keys(STATUS_LABEL) as TicketStatus[]).map((s, i) => ({
        id: s,
        label: STATUS_LABEL[s],
        keys: [String(i + 1)],
        checked: s === t.status,
      }));
      picker = (
        <Picker label="Set status…" heading={heading} items={items} numbered initial={index(items)} onClose={close}
          onSelect={(i) => apply(menu.ref, { kind: "status", status: i.id as TicketStatus })} />
      );
    } else if (menu.kind === "assign") {
      const items: PickerItem[] = [
        { id: "", label: "Unassigned", checked: !t.assignee },
        ...people.map((p) => ({
          id: p.handle,
          label: `@${p.handle} · ${p.name}`,
          icon: <ActorIcon actor={{ kind: p.agent ? "agent" : "human" }} provider={p.provider ?? null} />,
          detail: !isAvailableProvider(p.provider) ? `agent: ${UNAVAILABLE_LABEL}` : p.agent ? "agent: dispatches the ticket" : undefined,
          checked: p.handle === t.assignee,
        })),
      ];
      picker = (
        <Picker label="Assign to…" heading={heading} items={items} initial={index(items)} onClose={close}
          onSelect={(i) => apply(menu.ref, { kind: "assignee", handle: i.id || null })} />
      );
    } else if (menu.kind === "due") {
      const opts = dueOptions(new Date());
      const items: PickerItem[] = opts.map((o, i) => ({
        id: o.id,
        label: o.label,
        detail: o.day,
        keys: [String(i + 1)],
        checked: o.value === t.due,
      }));
      picker = (
        <Picker label="Set due date…" heading={heading} items={items} numbered onClose={close}
          onSelect={(i) => apply(menu.ref, { kind: "due", day: opts.find((o) => o.id === i.id)?.value ?? null })} />
      );
    } else {
      const items: PickerItem[] = [
        { id: "delete", label: "Delete ticket permanently", detail: "with comments, deliverables and runs", tone: "danger" },
        { id: "cancel", label: "Keep it" },
      ];
      picker = (
        <Picker label={`Delete ${menu.ref}?`} heading={heading} items={items} onClose={close}
          onSelect={(i) => i.id === "delete" && remove(menu.ref)} />
      );
    }
  }

  return (
    <>
      {picker}
      {error && (
        <div role="alert" className="fixed bottom-4 left-1/2 z-toast -translate-x-1/2 rounded-md border border-danger-border bg-danger-surface px-3 py-2 text-sm text-danger shadow-elevation-2">
          {error}
          <button type="button" onClick={() => setError(null)} className="ml-3 text-fg-muted hover:text-fg" aria-label="Dismiss">✕</button>
        </div>
      )}
    </>
  );
}
