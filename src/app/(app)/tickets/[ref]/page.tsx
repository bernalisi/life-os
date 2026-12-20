import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { actors, PRIORITIES, TICKET_STATUSES, TERMINAL_RUN_STATUSES } from "@/db/schema";
import { requireOwner } from "@/modules/core/session";
import { getTicketDetail, listProjects } from "@/modules/tasks/service";
import { AppError } from "@/lib/errors";
import { StatusBadge, RunStatusTag, STATUS_LABEL, PRIORITY_OPTION, fmtDateTime } from "@/components/badges";
import {
  assignAction,
  cancelRunAction,
  commentAction,
  retryRunAction,
  setStatusAction,
  updateTicketAction,
} from "../../actions";

const COMMENT_STYLE = {
  comment: "",
  question: "border-l-4 border-amber-400 pl-3",
  result: "border-l-4 border-emerald-500 pl-3",
  system: "text-zinc-500 italic",
} as const;

export default async function TicketPage({ params }: PageProps<"/tickets/[ref]">) {
  const { ref } = await params;
  const db = await getDb();
  const p = await requireOwner();
  let d;
  try {
    d = await getTicketDetail(db, p, ref);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const projects = await listProjects(db);
  const people = await db.select().from(actors).where(eq(actors.active, true)).orderBy(asc(actors.kind), asc(actors.handle));
  const { ticket, key } = d;
  const update = updateTicketAction.bind(null, key);
  const assign = assignAction.bind(null, key);
  const comment = commentAction.bind(null, key);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <div className="flex items-center gap-3 text-sm text-zinc-500">
          <Link href="/" className="hover:underline">Tickets</Link> / <span className="font-mono">{key}</span>
          <StatusBadge status={ticket.status} />
          {ticket.status === "review" && (
            <span className="ml-auto flex gap-2">
              <form action={setStatusAction.bind(null, key, "done")}><button className="btn">✓ Approve &amp; close</button></form>
              <form action={setStatusAction.bind(null, key, "todo")}><button className="btn-ghost">Send back</button></form>
            </span>
          )}
        </div>

        <form action={update} className="card space-y-3">
          <input name="title" defaultValue={ticket.title} className="input text-lg font-semibold" required />
          <div>
            <label className="label">Description</label>
            <textarea name="description" defaultValue={ticket.description} rows={8} className="input font-mono text-[13px]" placeholder="Context, links, constraints… (markdown)" />
          </div>
          <div>
            <label className="label">Definition of done (agents are graded against it)</label>
            <textarea name="acceptance" defaultValue={ticket.acceptance} rows={3} className="input font-mono text-[13px]" placeholder={"- One-page proposal in Italian\n- Includes salary benchmark and proposed raise"} />
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
            <div>
              <label className="label">Project</label>
              <input name="project" list="projects" defaultValue={d.project?.name ?? ""} className="input" />
              <datalist id="projects">
                {projects.map((x) => <option key={x.id} value={x.name} />)}
              </datalist>
            </div>
            <div>
              <label className="label">Status</label>
              <select name="status" defaultValue={ticket.status} className="input">
                {TICKET_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Priority</label>
              <select name="priority" defaultValue={ticket.priority} className="input">
                {PRIORITIES.map((s) => <option key={s} value={s}>{PRIORITY_OPTION[s]}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Due</label>
              <input type="date" name="due" defaultValue={ticket.dueAt?.toISOString().slice(0, 10)} className="input" />
            </div>
            <div>
              <label className="label">Labels</label>
              <input name="labels" defaultValue={ticket.labels.join(", ")} className="input" placeholder="work, hr" />
            </div>
          </div>
          <button className="btn">Save</button>
        </form>

        {d.deliverables.length > 0 && (
          <section className="card space-y-3">
            <h2 className="font-semibold">Deliverables</h2>
            {d.deliverables.map((x) => (
              <div key={x.id} className="rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
                <div className="mb-1 flex items-center gap-2 text-sm font-medium">
                  {x.url ? <a href={x.url} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline">{x.title} ↗</a> : x.title}
                  <span className="ml-auto text-xs font-normal text-zinc-500">{fmtDateTime(x.createdAt)}</span>
                </div>
                {x.content && <pre className="max-h-96 overflow-auto whitespace-pre-wrap font-sans text-sm">{x.content}</pre>}
              </div>
            ))}
          </section>
        )}

        <section className="card space-y-4">
          <h2 className="font-semibold">Discussion</h2>
          {d.comments.length === 0 && <p className="text-sm text-zinc-500">No comments yet.</p>}
          {d.comments.map(({ comment: c, author }) => (
            <div key={c.id} className={`text-sm ${COMMENT_STYLE[c.kind]}`}>
              <div className="mb-0.5 text-xs text-zinc-500">
                <b>{author ? `@${author.handle}` : "system"}</b> · {fmtDateTime(c.createdAt)}
                {c.kind !== "comment" && <span className="ml-1 uppercase">· {c.kind}</span>}
              </div>
              <div className="whitespace-pre-wrap">{c.body}</div>
            </div>
          ))}
          <form action={comment} className="space-y-2">
            <textarea name="body" rows={3} className="input" placeholder="Reply, answer an agent's question, add context…" required />
            <button className="btn">Comment</button>
          </form>
        </section>
      </div>

      <aside className="space-y-4">
        <form action={assign} className="card space-y-2">
          <label className="label">Assignee</label>
          <select name="assignee" defaultValue={d.assignee?.handle ?? ""} className="input">
            <option value="">Unassigned</option>
            {people.map((a) => (
              <option key={a.id} value={a.handle}>
                {a.kind === "agent" ? "🤖 " : "👤 "}
                {a.name} {a.adapter ? `(${a.adapter.replace("_", " ")})` : ""}
              </option>
            ))}
          </select>
          <textarea name="instructions" rows={3} className="input" placeholder="Instructions for this run (optional)" />
          <button className="btn w-full">{d.assignee ? "Re-assign / re-dispatch" : "Assign"}</button>
          <p className="text-xs text-zinc-500">Assigning to an agent pushes the work to it now. Re-assigning cancels open runs.</p>
        </form>

        <section className="card space-y-3">
          <h2 className="label">Agent runs</h2>
          {d.runs.length === 0 && <p className="text-sm text-zinc-500">None.</p>}
          {d.runs.map(({ run, agent }) => (
            <div key={run.id} className="space-y-1 border-b border-zinc-100 pb-2 text-sm last:border-0 dark:border-zinc-800">
              <div className="flex items-center gap-2">
                <span>🤖 @{agent.handle}</span>
                <span className="ml-auto"><RunStatusTag status={run.status} /></span>
              </div>
              <div className="font-mono text-[11px] text-zinc-500">{run.id} · {fmtDateTime(run.createdAt)}</div>
              {run.summary && <p className="text-xs">{run.summary}</p>}
              {run.lastError && <p className="text-xs text-red-600">{run.lastError} (attempt {run.attempts})</p>}
              <div className="flex gap-2 text-xs">
                {run.externalUrl && <a href={run.externalUrl} target="_blank" rel="noreferrer" className="text-sky-600 hover:underline">Open session ↗</a>}
                {TERMINAL_RUN_STATUSES.includes(run.status) ? (
                  run.status !== "succeeded" && (
                    <form action={retryRunAction.bind(null, key, run.id)}><button className="text-sky-600 hover:underline">Retry</button></form>
                  )
                ) : (
                  <form action={cancelRunAction.bind(null, key, run.id)}><button className="text-red-600 hover:underline">Cancel</button></form>
                )}
              </div>
            </div>
          ))}
        </section>

        <section className="card space-y-1.5">
          <h2 className="label">Activity</h2>
          {d.activity.map(({ activity: a, actor }) => (
            <div key={a.id} className="text-xs text-zinc-500">
              <b>{actor ? `@${actor.handle}` : "system"}</b> {a.action.replaceAll("_", " ")} · {fmtDateTime(a.createdAt)}
            </div>
          ))}
        </section>
      </aside>
    </div>
  );
}
