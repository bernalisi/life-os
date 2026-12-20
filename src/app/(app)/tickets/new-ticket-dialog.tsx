"use client";

import { ActorIcon, isAvailableProvider, UNAVAILABLE_LABEL, type Provider } from "@/components/actor-icon";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import type { Priority } from "@/db/schema";
import { PRIORITY_LABEL, PRIORITY_OPTION } from "@/components/badges";
import { Kbd } from "@/components/ui/kbd";
import { Picker, type PickerItem } from "@/components/ui/picker";
import { createTicketAction, newTicketOptionsAction, type NewTicket } from "../actions";
import { isTypingTarget } from "../nav";
import { dueOptions, parseDay } from "../shortcuts";

type Person = { handle: string; name: string; agent: boolean; provider?: Provider | null };
type Field = "priority" | "assign" | "project" | "due";

/** ⌥ + key inside the dialog (plain key when focus is not in a text field). `code`, so macOS ⌥ letters still match. */
const FIELD_KEYS: Record<string, Field> = { KeyP: "priority", KeyA: "assign", KeyR: "project", KeyT: "due" };

const dayLabel = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
};

const EMPTY = (project: string | null): NewTicket => ({
  title: "",
  description: "",
  priority: "normal",
  assignee: null,
  project,
  due: null,
});

/**
 * Linear-style "New ticket" dialog, opened with `C` from anywhere (or the + buttons in the nav).
 * Title, description and chips for priority, assignee, project and due date, each with a ⌥ shortcut.
 * Stays mounted while closed so the draft and the "created" toast survive.
 */
export function NewTicketDialog({ open, onClose, defaultProject }: { open: boolean; onClose: () => void; defaultProject: string | null }) {
  const [draft, setDraft] = useState<NewTicket>(() => EMPTY(defaultProject));
  const [menu, setMenu] = useState<Field | null>(null);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<string | null>(null);
  const [options, setOptions] = useState<{ people: Person[]; projects: string[] }>({ people: [], projects: [] });
  const [pending, startTransition] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const touched = draft.title.trim() !== "" || draft.description.trim() !== "";

  // on open: clear the last error and prefill the project being viewed (unless a draft is kept)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setError(null);
      if (!touched) setDraft((d) => ({ ...d, project: defaultProject }));
    }
  }

  // while open: fresh people/projects, focus the title, no page scroll
  useEffect(() => {
    if (!open) return;
    titleRef.current?.focus();
    let live = true;
    newTicketOptionsAction().then((o) => live && setOptions(o));
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      live = false;
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!created) return;
    const t = setTimeout(() => setCreated(null), 6000);
    return () => clearTimeout(t);
  }, [created]);

  const set = (patch: Partial<NewTicket>) => setDraft((d) => ({ ...d, ...patch }));

  function submit() {
    if (pending) return;
    if (!draft.title.trim()) {
      setError("Title is required");
      titleRef.current?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await createTicketAction(draft);
      if (res.error) return setError(res.error);
      setCreated(res.key ?? null);
      // keep the chips for the next one with "Create more", like Linear
      setDraft((d) => (more ? { ...d, title: "", description: "" } : EMPTY(defaultProject)));
      if (more) titleRef.current?.focus();
      else onClose();
    });
  }

  const toast = created && (
    <div role="status" className="fixed bottom-4 left-1/2 z-toast flex -translate-x-1/2 items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg shadow-elevation-2">
      <span>
        <span className="font-mono">{created}</span> created
      </span>
      <Link href={`/?t=${created}`} scroll={false} onClick={() => setCreated(null)} className="font-medium text-accent hover:underline">
        Open
      </Link>
      <button type="button" onClick={() => setCreated(null)} className="text-fg-muted hover:text-fg" aria-label="Dismiss">✕</button>
    </div>
  );

  if (!open) return toast || null;

  // ---- pickers
  const heading = draft.title.trim() ? `New ticket · ${draft.title.trim()}` : "New ticket";
  const closeMenu = () => setMenu(null);
  const index = (items: PickerItem[]) => Math.max(items.findIndex((i) => i.checked), 0);
  let picker: React.ReactNode = null;
  if (menu === "priority") {
    const items: PickerItem[] = (Object.keys(PRIORITY_OPTION) as Priority[]).map((p, i) => ({
      id: p,
      label: PRIORITY_OPTION[p],
      keys: [String(i + 1)],
      checked: p === draft.priority,
    }));
    picker = (
      <Picker label="Set priority…" heading={heading} items={items} numbered initial={index(items)} onClose={closeMenu}
        onSelect={(i) => set({ priority: i.id as Priority })} />
    );
  } else if (menu === "assign") {
    const items: PickerItem[] = [
      { id: "", label: "Unassigned", checked: !draft.assignee },
      ...options.people.map((p) => ({
        id: p.handle,
        label: `@${p.handle} · ${p.name}`,
        icon: <ActorIcon actor={{ kind: p.agent ? "agent" : "human" }} provider={p.provider ?? null} />,
        detail: !isAvailableProvider(p.provider) ? `agent: ${UNAVAILABLE_LABEL}` : p.agent ? "agent: dispatches the ticket" : undefined,
        checked: p.handle === draft.assignee,
      })),
    ];
    picker = (
      <Picker label="Assign to…" heading={heading} items={items} initial={index(items)} onClose={closeMenu}
        onSelect={(i) => set({ assignee: i.id || null })} />
    );
  } else if (menu === "project") {
    const items: PickerItem[] = [
      { id: "", label: "No project", checked: !draft.project },
      ...options.projects.map((name) => ({ id: `p:${name}`, label: name, checked: name === draft.project })),
    ];
    const known = new Set(options.projects.map((n) => n.toLowerCase()));
    picker = (
      <Picker label="Set project…" heading={heading} items={items} initial={index(items)} onClose={closeMenu}
        fromQuery={(q) => (known.has(q.trim().toLowerCase()) ? null : { id: `new:${q.trim()}`, label: `Create project “${q.trim()}”` })}
        onSelect={(i) => set({ project: i.id ? i.id.replace(/^(p|new):/, "") : null })} />
    );
  } else if (menu === "due") {
    const opts = dueOptions(new Date());
    // not numbered: digits are for typing a date ("5/1"); "tom" + ↵ picks Tomorrow
    const items: PickerItem[] = opts.map((o) => ({
      id: o.id,
      label: o.label,
      detail: o.day,
      checked: o.value === draft.due,
    }));
    picker = (
      <Picker label="Set due date… (or type a date: 5/1)" heading={heading} items={items} onClose={closeMenu}
        fromQuery={(q) => {
          const day = parseDay(q, new Date());
          return day ? { id: `day:${day}`, label: dayLabel(day), detail: day } : null;
        }}
        onSelect={(i) => set({ due: i.id.startsWith("day:") ? i.id.slice(4) : (opts.find((o) => o.id === i.id)?.value ?? null) })} />
    );
  }

  const chips: { field: Field; label: string; value: string | null; keyHint: string }[] = [
    { field: "priority", label: "Priority", value: draft.priority === "normal" ? null : PRIORITY_LABEL[draft.priority], keyHint: "P" },
    { field: "assign", label: "Assignee", value: draft.assignee && `@${draft.assignee}`, keyHint: "A" },
    { field: "project", label: "Project", value: draft.project, keyHint: "R" },
    { field: "due", label: "Due date", value: draft.due && dayLabel(draft.due), keyHint: "T" },
  ];

  return (
    <div className="fixed inset-0 z-dialog">
      <button type="button" tabIndex={-1} aria-label="Close" className="absolute inset-0 bg-scrim" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="New ticket"
        className="absolute top-4 left-1/2 flex w-[min(100%-1rem,48rem)] -translate-x-1/2 flex-col rounded-lg border border-border bg-surface shadow-elevation-3 md:top-[12vh]"
        onKeyDown={(e) => {
          // the page's own shortcuts (ticket keys, Escape closing the panel) stay out of the dialog
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            onClose();
            return;
          }
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey || (!e.shiftKey && e.target === titleRef.current))) {
            e.preventDefault();
            submit();
            return;
          }
          const field = FIELD_KEYS[e.code];
          const plain = !e.altKey && !e.metaKey && !e.ctrlKey && !e.shiftKey && !isTypingTarget(e.target);
          if (field && ((e.altKey && !e.metaKey && !e.ctrlKey) || plain)) {
            e.preventDefault();
            setMenu(field);
          }
        }}
      >
        <div className="flex items-center gap-2 px-4 pt-3 text-sm text-fg-muted">
          <span className="rounded-md border border-border px-1.5 py-0.5 text-xs">{draft.project ?? "No project"}</span>
          <span aria-hidden>›</span>
          <span>New ticket</span>
          <button type="button" onClick={onClose} className="ml-auto rounded-md px-1.5 py-0.5 hover:bg-surface-hover hover:text-fg" aria-label="Close (esc)">
            ✕
          </button>
        </div>
        <div className="px-4 pt-2">
          <input
            ref={titleRef}
            value={draft.title}
            onChange={(e) => set({ title: e.target.value })}
            aria-label="Ticket title"
            placeholder="Ticket title"
            className="w-full bg-transparent text-xl font-medium text-fg outline-none placeholder:text-fg-placeholder"
          />
          <textarea
            value={draft.description}
            onChange={(e) => set({ description: e.target.value })}
            aria-label="Description"
            placeholder="Add description…"
            rows={3}
            className="mt-2 w-full resize-none bg-transparent text-base text-fg outline-none placeholder:text-fg-placeholder"
          />
        </div>
        <div className="flex flex-wrap gap-1.5 px-4 pb-3">
          {chips.map((c) => (
            <button
              key={c.field}
              type="button"
              onClick={() => setMenu(c.field)}
              title={`${c.label} (⌥${c.keyHint})`}
              className={`inline-flex h-7 items-center gap-1.5 rounded-md border border-border px-2 text-sm hover:bg-surface-hover ${
                c.value ? "text-fg" : "text-fg-muted"
              }`}
            >
              <span>{c.value ?? c.label}</span>
              <span className="hidden md:contents">
                <Kbd>⌥{c.keyHint}</Kbd>
              </span>
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 border-t border-border px-4 py-2.5">
          {error && <span role="alert" className="min-w-0 truncate text-sm text-danger">{error}</span>}
          <label className="ml-auto flex cursor-pointer items-center gap-2 text-sm text-fg-secondary">
            <input type="checkbox" checked={more} onChange={(e) => setMore(e.target.checked)} />
            Create more
          </label>
          <button type="button" onClick={submit} disabled={pending} className="btn">
            {pending ? "Creating…" : "Create ticket"}
          </button>
        </div>
      </div>
      {picker}
      {toast}
    </div>
  );
}
