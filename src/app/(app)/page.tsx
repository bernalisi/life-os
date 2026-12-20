import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { actors, PRIORITIES, type TicketStatus } from "@/db/schema";
import { requireOwner } from "@/modules/core/session";
import { listProjects, listTickets } from "@/modules/tasks/service";
import { StatusBadge, PriorityTag, PRIORITY_OPTION, STATUS_LABEL, fmtDate } from "@/components/badges";
import { createTicketAction } from "./actions";
import { TicketBoard } from "./ticket-board";
import { loadTicket, TicketDetail } from "./tickets/ticket-detail";
import { CloseOnEscape } from "./tickets/close-on-escape";
import { TicketShortcuts, type ShortcutTicket } from "./tickets/ticket-shortcuts";
import { NEW_TICKET_INPUT } from "./nav";
import { isoDay } from "./shortcuts";
import { TicketKeyNav } from "./tickets/ticket-key-nav";

const COLUMNS: TicketStatus[] = ["inbox", "todo", "in_progress", "waiting", "review"];

type Row = Awaited<ReturnType<typeof listTickets>>[number];

function isOverdue(d: Date | null) {
  if (!d) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return new Date(d) < today;
}

function Due({ date }: { date: Date | null }) {
  if (!date) return null;
  return <span className={isOverdue(date) ? "font-medium text-danger" : ""}>{fmtDate(date)}</span>;
}

export default async function TicketsPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const view = sp.view === "board" ? "board" : "list";
  const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
  const assignee = str(sp.assignee);
  const project = str(sp.project);
  const q = str(sp.q);
  const closed = sp.closed === "1";
  const open = str(sp.t)?.toUpperCase(); // ticket shown in the side panel, e.g. "T-12"
  const focusNew = sp.new === "1"; // `C` from another page

  const db = await getDb();
  const p = await requireOwner();
  const [rows, people, projects] = await Promise.all([
    listTickets(db, p, { assignee, project, q, includeClosed: closed }),
    db.select().from(actors).where(eq(actors.active, true)).orderBy(asc(actors.kind), asc(actors.handle)),
    listProjects(db),
  ]);
  const panel = open ? await loadTicket(open) : null;
  const overdueCount = rows.filter((r) => isOverdue(r.ticket.dueAt) && !["done", "cancelled"].includes(r.ticket.status)).length;

  // list view: group by project, in project-name order, "No project" last
  const groups = new Map<string, Row[]>();
  for (const r of rows) {
    const key = r.project?.name ?? "";
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const groupNames = [...groups.keys()].sort((a, b) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b)));

  const qs = (patch: Record<string, string | undefined>) => {
    const u = new URLSearchParams();
    const merged = { view, assignee, project, q, closed: closed ? "1" : undefined, ...patch };
    for (const [k, v] of Object.entries(merged)) if (v) u.set(k, v);
    return `/?${u}`;
  };
  const closeHref = qs({});
  const rowClass = (n: number) => (open === `T-${n}` ? "bg-surface-selected" : "");

  // what the keyboard shortcuts (P, S, A, T, D) need to know about each ticket on screen
  const shortcutTickets: Record<string, ShortcutTicket> = {};
  const toShortcut = (t: Row["ticket"], a: { handle: string } | null | undefined): ShortcutTicket => ({
    title: t.title,
    priority: t.priority,
    status: t.status,
    assignee: a?.handle ?? null,
    due: t.dueAt ? isoDay(new Date(t.dueAt)) : null,
  });
  for (const r of rows) shortcutTickets[`T-${r.ticket.number}`] = toShortcut(r.ticket, r.assignee);
  if (panel) shortcutTickets[panel.d.key] ??= toShortcut(panel.d.ticket, panel.d.assignee);
  // arrow-key navigation order in the side panel: the list's rows, or the board's columns
  const refOf = (r: Row) => `T-${r.ticket.number}`;
  const navColumns =
    view === "board"
      ? COLUMNS.map((status) => rows.filter((r) => r.ticket.status === status).map(refOf))
      : [groupNames.flatMap((name) => groups.get(name)!.map(refOf))];
  const navHrefs = Object.fromEntries(rows.map((r) => [refOf(r), qs({ t: refOf(r) })]));

  return (
    <div className="space-y-6">
      <form action={createTicketAction} className="card flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label className="label">New ticket</label>
          <input id={NEW_TICKET_INPUT} name="title" className="input" placeholder="What needs to happen? (C)" required autoFocus={focusNew} />
        </div>
        <div>
          <label className="label">Project</label>
          <input name="project" list="projects" defaultValue={project} className="input w-40" placeholder="—" />
          <datalist id="projects">
            {projects.map((x) => <option key={x.id} value={x.name} />)}
          </datalist>
        </div>
        <div>
          <label className="label">Assign</label>
          <select name="assignee" className="input">
            <option value="">—</option>
            {people.map((a) => (
              <option key={a.id} value={a.handle}>
                {a.kind === "agent" ? "🤖 " : ""}
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Priority</label>
          <select name="priority" className="input" defaultValue="normal">
            {PRIORITIES.map((x) => <option key={x} value={x}>{PRIORITY_OPTION[x]}</option>)}
          </select>
        </div>
        <div>
          <label className="label">Due</label>
          <input name="due" type="date" className="input" />
        </div>
        <button className="btn">Add</button>
        <button className="btn-ghost" name="open" value="1">Add &amp; open</button>
      </form>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Link href={qs({ project: undefined })} className={!project ? "btn" : "btn-ghost"}>All</Link>
        {projects.map((x) => (
          <Link key={x.id} href={qs({ project: x.name })} className={project === x.name ? "btn" : "btn-ghost"}>
            {x.name}
          </Link>
        ))}
      </div>

      <form className="flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="view" value={view} />
        {project && <input type="hidden" name="project" value={project} />}
        <input name="q" defaultValue={q} placeholder="Search…" className="input max-w-xs" />
        <select name="assignee" defaultValue={assignee ?? ""} className="input max-w-48">
          <option value="">Anyone</option>
          {people.map((a) => (
            <option key={a.id} value={a.handle}>@{a.handle}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-fg-secondary">
          <input type="checkbox" name="closed" value="1" defaultChecked={closed} /> include closed
        </label>
        <button className="btn-ghost">Filter</button>
        {overdueCount > 0 && <span className="font-medium text-danger">{overdueCount} overdue</span>}
        <div className="ml-auto flex gap-1">
          <Link href={qs({ view: "list" })} className={view === "list" ? "btn" : "btn-ghost"}>List</Link>
          <Link href={qs({ view: "board" })} className={view === "board" ? "btn" : "btn-ghost"}>Board</Link>
        </div>
      </form>

      {view === "board" ? (
        <TicketBoard
          columns={COLUMNS.map((status) => ({ status, label: STATUS_LABEL[status] }))}
          cards={rows
            .filter((r) => COLUMNS.includes(r.ticket.status))
            .map(({ ticket, assignee: a, project: prj }) => ({
              id: ticket.id,
              ref: `T-${ticket.number}`,
              status: ticket.status,
              node: (
                <Link
                  href={qs({ t: `T-${ticket.number}` })}
                  scroll={false}
                  draggable={false}
                  data-ticket-ref={`T-${ticket.number}`}
                  className={`block rounded-md border p-2.5 text-sm shadow-xs outline-none hover:border-border-strong data-selected:ring-2 data-selected:ring-border-strong ${
                    open === `T-${ticket.number}` ? "border-border-strong bg-surface-selected" : "border-border bg-surface"
                  }`}
                >
                  <div className="mb-1 flex items-center gap-2 text-xs text-fg-muted">
                    <span className="font-mono">T-{ticket.number}</span>
                    <PriorityTag priority={ticket.priority} />
                    <span className="ml-auto"><Due date={ticket.dueAt} /></span>
                  </div>
                  <div className="font-medium leading-snug">{ticket.title}</div>
                  <div className="mt-1 flex gap-2 text-xs text-fg-muted">
                    {prj && <span>{prj.name}</span>}
                    {a && <span className="ml-auto">{a.kind === "agent" ? "🤖" : "👤"} @{a.handle}</span>}
                  </div>
                </Link>
              ),
            }))}
        />
      ) : (
        <div className="space-y-4">
          {rows.length === 0 && <p className="card text-sm text-fg-muted">No tickets.</p>}
          {groupNames.map((name) => (
            <section key={name || "none"} className="card p-0">
              <h2 className="border-b border-border px-4 py-2 text-sm font-semibold">
                {name || "No project"} <span className="font-normal text-fg-muted">· {groups.get(name)!.length}</span>
              </h2>
              <div className="divide-y divide-border">
                {groups.get(name)!.map(({ ticket, assignee: a }) => (
                  <Link
                    key={ticket.id}
                    href={qs({ t: `T-${ticket.number}` })}
                    scroll={false}
                    data-ticket-ref={`T-${ticket.number}`}
                    className={`flex items-center gap-3 px-4 py-2.5 text-sm outline-none hover:bg-surface-hover data-selected:bg-surface-hover data-selected:ring-2 data-selected:ring-inset data-selected:ring-border-strong ${rowClass(ticket.number)}`}
                  >
                    <span className="w-12 font-mono text-xs text-fg-muted">T-{ticket.number}</span>
                    <PriorityTag priority={ticket.priority} />
                    <span className="flex-1 truncate font-medium">{ticket.title}</span>
                    <StatusBadge status={ticket.status} />
                    <span className="w-16 text-right text-xs text-fg-muted"><Due date={ticket.dueAt} /></span>
                    <span className="w-20 truncate text-right text-xs text-fg-muted">{a ? `@${a.handle}` : ""}</span>
                  </Link>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      <TicketShortcuts
        tickets={shortcutTickets}
        people={people.map((a) => ({ handle: a.handle, name: a.name, agent: a.kind === "agent" }))}
        openRef={panel?.d.key ?? null}
        afterDeleteHref={closeHref}
      />

      {open && (
        <>
          <CloseOnEscape href={closeHref} />
          <TicketKeyNav open={open} columns={navColumns} hrefs={navHrefs} />
          <Link href={closeHref} scroll={false} aria-label="Close ticket" className="fixed inset-0 z-overlay hidden bg-scrim sm:block" />
          <aside
            key={open}
            className="fixed inset-y-0 right-0 z-overlay w-full overflow-y-auto border-l border-border bg-canvas p-4 shadow-elevation-3 sm:max-w-2xl"
          >
            {panel ? (
              <TicketDetail data={panel} variant="panel" closeHref={closeHref} />
            ) : (
              <div className="flex items-center gap-3 text-sm text-fg-muted">
                <span>Ticket {open} not found.</span>
                <Link href={closeHref} scroll={false} className="btn-ghost ml-auto" aria-label="Close">✕</Link>
              </div>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
