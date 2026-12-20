import Link from "next/link";
import { ActorTag, isAvailableProvider, providerOf, UnavailableTag } from "@/components/actor-icon";
import { ActorSelect } from "@/components/actor-select";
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
} from "../actions";

const COMMENT_STYLE = {
  comment: "",
  question: "border-l-4 border-warning pl-3",
  result: "border-l-4 border-success pl-3",
  system: "text-fg-muted italic",
} as const;

/** Loads everything the ticket view needs; `null` when the ticket does not exist. */
export async function loadTicket(ref: string) {
  const db = await getDb();
  const p = await requireOwner();
  let d;
  try {
    d = await getTicketDetail(db, p, ref);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) return null;
    throw e;
  }
  const [projects, people] = await Promise.all([
    listProjects(db),
    db.select().from(actors).where(eq(actors.active, true)).orderBy(asc(actors.kind), asc(actors.handle)),
  ]);
  return { d, projects, people };
}

type Data = NonNullable<Awaited<ReturnType<typeof loadTicket>>>;

/**
 * The ticket view. `page` is the standalone /tickets/T-n layout (two columns on desktop);
 * `panel` is the side panel opened from the tickets list (one column, with a close link).
 */
export function TicketDetail({ data, variant, closeHref }: { data: Data; variant: "page" | "panel"; closeHref?: string }) {
  const { d, projects, people } = data;
  const { ticket, key } = d;
  const update = updateTicketAction.bind(null, key);
  const assign = assignAction.bind(null, key);
  const comment = commentAction.bind(null, key);
  const panel = variant === "panel";

  return (
    <div className={panel ? "space-y-4" : "grid gap-6 lg:grid-cols-[1fr_320px]"}>
      <div className={panel ? "space-y-4" : "space-y-6"}>
        <div className="flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          {panel ? (
            <Link href={`/tickets/${key}`} className="font-mono hover:underline" title="Open full page">{key} ↗</Link>
          ) : (
            <>
              <Link href="/" className="hover:underline">Tickets</Link> / <span className="font-mono">{key}</span>
            </>
          )}
          <StatusBadge status={ticket.status} />
          <span className="ml-auto flex items-center gap-2">
            {ticket.status === "review" && (
              <>
                <form action={setStatusAction.bind(null, key, "done")}><button className="btn">✓ Approve &amp; close</button></form>
                <form action={setStatusAction.bind(null, key, "todo")}><button className="btn-ghost">Send back</button></form>
              </>
            )}
            {panel && closeHref && (
              <Link href={closeHref} scroll={false} className="btn-ghost" aria-label="Close" title="Close (Esc) · ↑ ↓ previous / next ticket">✕</Link>
            )}
          </span>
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
          <div className={`grid grid-cols-2 gap-3 ${panel ? "sm:grid-cols-3" : "md:grid-cols-5"}`}>
            <div>
              <label className="label">Project</label>
              <input name="project" list="ticket-projects" defaultValue={d.project?.name ?? ""} className="input" />
              <datalist id="ticket-projects">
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
              <div key={x.id} className="rounded-md border border-border p-3">
                <div className="mb-1 flex items-center gap-2 text-sm font-medium">
                  {x.url ? <a href={x.url} target="_blank" rel="noreferrer" className="text-accent hover:underline">{x.title} ↗</a> : x.title}
                  <span className="ml-auto text-xs font-normal text-fg-muted">{fmtDateTime(x.createdAt)}</span>
                </div>
                {x.content && <pre className="max-h-96 overflow-auto whitespace-pre-wrap font-sans text-sm">{x.content}</pre>}
              </div>
            ))}
          </section>
        )}

        <section className="card space-y-4">
          <h2 className="font-semibold">Discussion</h2>
          {d.comments.length === 0 && <p className="text-sm text-fg-muted">No comments yet.</p>}
          {d.comments.map(({ comment: c, author }) => (
            <div key={c.id} className={`text-sm ${COMMENT_STYLE[c.kind]}`}>
              <div className="mb-0.5 text-xs text-fg-muted">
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
          <div className="flex items-center justify-between gap-2">
            <label className="label">Assignee</label>
            {d.assignee && (
              <span className="flex items-center gap-2">
                {!isAvailableProvider(providerOf(d.assignee)) && <UnavailableTag />}
                <ActorTag actor={d.assignee} className="text-sm" />
              </span>
            )}
          </div>
          <ActorSelect
            name="assignee"
            label="Assignee"
            defaultValue={d.assignee?.handle ?? ""}
            options={[
              { value: "", label: "Unassigned" },
              ...people.map((a) => ({
                value: a.handle,
                label: a.name,
                detail: a.adapter ? `(${a.adapter.replace("_", " ")})` : undefined,
                kind: a.kind,
                provider: providerOf(a),
                unavailable: !isAvailableProvider(providerOf(a)),
              })),
            ]}
          />
          <textarea name="instructions" rows={3} className="input" placeholder="Instructions for this run (optional)" />
          <button className="btn w-full">{d.assignee ? "Re-assign / re-dispatch" : "Assign"}</button>
          <p className="text-xs text-fg-muted">Assigning to an agent pushes the work to it now. Re-assigning cancels open runs.</p>
        </form>

        <section className="card space-y-3">
          <h2 className="label">Agent runs</h2>
          {d.runs.length === 0 && <p className="text-sm text-fg-muted">None.</p>}
          {d.runs.map(({ run, agent }) => (
            <div key={run.id} className="space-y-1 border-b border-border pb-2 text-sm last:border-0">
              <div className="flex items-center gap-2">
                <ActorTag actor={agent} />
                <span className="ml-auto"><RunStatusTag status={run.status} /></span>
              </div>
              <div className="font-mono text-[11px] text-fg-muted">{run.id} · {fmtDateTime(run.createdAt)}</div>
              {run.summary && <p className="text-xs">{run.summary}</p>}
              {run.lastError && <p className="text-xs text-danger">{run.lastError} (attempt {run.attempts})</p>}
              <div className="flex gap-2 text-xs">
                {run.externalUrl && <a href={run.externalUrl} target="_blank" rel="noreferrer" className="text-accent hover:underline">Open session ↗</a>}
                {TERMINAL_RUN_STATUSES.includes(run.status) ? (
                  run.status !== "succeeded" && (
                    <form action={retryRunAction.bind(null, key, run.id)}><button className="text-accent hover:underline">Retry</button></form>
                  )
                ) : (
                  <form action={cancelRunAction.bind(null, key, run.id)}><button className="text-danger hover:underline">Cancel</button></form>
                )}
              </div>
            </div>
          ))}
        </section>

        <section className="card space-y-1.5">
          <h2 className="label">Activity</h2>
          {d.activity.map(({ activity: a, actor }) => (
            <div key={a.id} className="text-xs text-fg-muted">
              <b>{actor ? `@${actor.handle}` : "system"}</b> {a.action.replaceAll("_", " ")} · {fmtDateTime(a.createdAt)}
            </div>
          ))}
        </section>
      </aside>
    </div>
  );
}
