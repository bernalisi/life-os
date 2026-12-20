import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { actors, type TicketStatus } from "@/db/schema";
import { requireOwner } from "@/modules/core/session";
import { listTickets } from "@/modules/tasks/service";
import { StatusBadge, PriorityTag, STATUS_LABEL, fmtDate } from "@/components/badges";
import { createTicketAction } from "./actions";

const COLUMNS: TicketStatus[] = ["inbox", "todo", "in_progress", "waiting", "review"];

export default async function TicketsPage({ searchParams }: PageProps<"/">) {
  const sp = await searchParams;
  const view = sp.view === "list" ? "list" : "board";
  const assignee = typeof sp.assignee === "string" ? sp.assignee : undefined;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const closed = sp.closed === "1";

  const db = await getDb();
  const p = await requireOwner();
  const [rows, people] = await Promise.all([
    listTickets(db, p, { assignee, q, includeClosed: closed }),
    db.select().from(actors).where(eq(actors.active, true)).orderBy(asc(actors.kind), asc(actors.handle)),
  ]);
  const overdue = (d: Date | null) => d && new Date(d) < new Date();

  return (
    <div className="space-y-6">
      <form action={createTicketAction} className="card flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <label className="label">New ticket</label>
          <input name="title" className="input" placeholder="What needs to happen? e.g. Draft salary-raise proposal for Marco" required />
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
            <option value="urgent">Urgent</option>
            <option value="high">High</option>
            <option value="normal">Normal</option>
            <option value="low">Low</option>
          </select>
        </div>
        <div>
          <label className="label">Due</label>
          <input name="due" type="date" className="input" />
        </div>
        <button className="btn">Add</button>
        <button className="btn-ghost" name="open" value="1">Add &amp; open</button>
      </form>

      <form className="flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="view" value={view} />
        <input name="q" defaultValue={q} placeholder="Search…" className="input max-w-xs" />
        <select name="assignee" defaultValue={assignee ?? ""} className="input max-w-48">
          <option value="">Anyone</option>
          {people.map((a) => (
            <option key={a.id} value={a.handle}>@{a.handle}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-zinc-600">
          <input type="checkbox" name="closed" value="1" defaultChecked={closed} /> include closed
        </label>
        <button className="btn-ghost">Filter</button>
        <div className="ml-auto flex gap-1">
          <Link href="/?view=board" className={view === "board" ? "btn" : "btn-ghost"}>Board</Link>
          <Link href="/?view=list" className={view === "list" ? "btn" : "btn-ghost"}>List</Link>
        </div>
      </form>

      {view === "board" ? (
        <div className="grid gap-3 md:grid-cols-5">
          {COLUMNS.map((col) => {
            const items = rows.filter((r) => r.ticket.status === col);
            return (
              <section key={col} className="min-h-40 rounded-lg bg-zinc-100 p-2 dark:bg-zinc-900/60">
                <h2 className="mb-2 flex items-center justify-between px-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
                  {STATUS_LABEL[col]} <span>{items.length}</span>
                </h2>
                <div className="space-y-2">
                  {items.map(({ ticket, assignee: a }) => (
                    <Link
                      key={ticket.id}
                      href={`/tickets/T-${ticket.number}`}
                      className="block rounded-md border border-zinc-200 bg-white p-2.5 text-sm shadow-sm hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900"
                    >
                      <div className="mb-1 flex items-center gap-2 text-xs text-zinc-500">
                        <span className="font-mono">T-{ticket.number}</span>
                        <PriorityTag priority={ticket.priority} />
                        {ticket.dueAt && (
                          <span className={overdue(ticket.dueAt) ? "text-red-600" : ""}>{fmtDate(ticket.dueAt)}</span>
                        )}
                      </div>
                      <div className="font-medium leading-snug">{ticket.title}</div>
                      {a && <div className="mt-1 text-xs text-zinc-500">{a.kind === "agent" ? "🤖" : "👤"} @{a.handle}</div>}
                    </Link>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="card divide-y divide-zinc-100 p-0 dark:divide-zinc-800">
          {rows.length === 0 && <p className="p-4 text-sm text-zinc-500">No tickets.</p>}
          {rows.map(({ ticket, assignee: a, project }) => (
            <Link key={ticket.id} href={`/tickets/T-${ticket.number}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-zinc-50 dark:hover:bg-zinc-800/50">
              <span className="w-14 font-mono text-xs text-zinc-500">T-{ticket.number}</span>
              <StatusBadge status={ticket.status} />
              <span className="flex-1 truncate font-medium">{ticket.title}</span>
              {project && <span className="text-xs text-zinc-500">{project.name}</span>}
              <PriorityTag priority={ticket.priority} />
              <span className={`w-16 text-right text-xs ${overdue(ticket.dueAt) ? "text-red-600" : "text-zinc-500"}`}>{fmtDate(ticket.dueAt)}</span>
              <span className="w-24 truncate text-right text-xs text-zinc-500">{a ? `@${a.handle}` : ""}</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
