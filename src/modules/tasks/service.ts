import { and, asc, desc, eq, ilike, inArray, notInArray, or, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import {
  activity,
  actors,
  agentRuns,
  comments,
  deliverables,
  links,
  projects,
  tickets,
  TERMINAL_RUN_STATUSES,
  type Actor,
  type AgentRun,
  type CommentKind,
  type Priority,
  type RunStatus,
  type Ticket,
  type TicketStatus,
} from "@/db/schema";
import { newId } from "@/lib/ids";
import { AppError, forbidden, notFound } from "@/lib/errors";
import { logActivity } from "@/modules/core/activity";
import { requireScope } from "@/modules/core/authz";
import type { Principal } from "@/modules/core/tokens";
import { dispatchSoon } from "@/dispatch/schedule";

export const ticketKey = (t: Pick<Ticket, "number">) => `T-${t.number}`;

// ------------------------------------------------------------------ lookup helpers

/** Accepts "T-42", "42", or a raw id. */
export async function resolveTicket(db: Db, ref: string): Promise<Ticket> {
  const m = /^(?:t-)?(\d+)$/i.exec(ref.trim());
  const where = m ? eq(tickets.number, Number(m[1])) : eq(tickets.id, ref.trim());
  const [t] = await db.select().from(tickets).where(where).limit(1);
  if (!t) throw notFound(`ticket ${ref}`);
  return t;
}

/** Accepts an actor id or handle ("claude", "me"). */
export async function resolveActor(db: Db, ref: string): Promise<Actor> {
  const r = ref.trim().replace(/^@/, "");
  const [a] = await db
    .select()
    .from(actors)
    .where(or(eq(actors.id, r), eq(actors.handle, r)))
    .limit(1);
  if (!a) throw notFound(`actor ${ref}`);
  return a;
}

export async function ticketsByIds(db: Db, ids: string[]): Promise<Ticket[]> {
  if (!ids.length) return [];
  return db.select().from(tickets).where(inArray(tickets.id, ids)).orderBy(asc(tickets.number));
}

// ------------------------------------------------------------------ queries

export interface TicketFilter {
  status?: TicketStatus[];
  /** actor id or handle; several match any of them */
  assignee?: string | string[];
  /** project id or name; several match any of them */
  project?: string | string[];
  q?: string;
  includeClosed?: boolean;
  limit?: number;
}

export async function listTickets(db: Db, p: Principal, f: TicketFilter = {}) {
  requireScope(p, "tasks:read");
  const where: SQL[] = [];
  if (f.status?.length) where.push(inArray(tickets.status, f.status));
  else if (!f.includeClosed) where.push(notInArray(tickets.status, ["done", "cancelled"]));
  const assigneeRefs = [f.assignee ?? []].flat().filter(Boolean);
  if (assigneeRefs.length) {
    const ids = await Promise.all(assigneeRefs.map(async (r) => (await resolveActor(db, r)).id));
    where.push(inArray(tickets.assigneeId, ids));
  }
  const projectRefs = [f.project ?? []].flat().filter(Boolean);
  if (projectRefs.length) {
    const ids = (await Promise.all(projectRefs.map((r) => findProject(db, r)))).flatMap((prj) => (prj ? [prj.id] : []));
    if (!ids.length) return [];
    where.push(inArray(tickets.projectId, ids));
  }
  if (f.q) {
    const q = `%${f.q}%`;
    where.push(or(ilike(tickets.title, q), ilike(tickets.description, q))!);
  }
  return db
    .select({ ticket: tickets, assignee: actors, project: projects })
    .from(tickets)
    .leftJoin(actors, eq(actors.id, tickets.assigneeId))
    .leftJoin(projects, eq(projects.id, tickets.projectId))
    .where(where.length ? and(...where) : undefined)
    .orderBy(
      sql`case ${tickets.priority} when 'urgent' then 0 when 'high' then 1 when 'normal' then 2 else 3 end`,
      asc(tickets.dueAt),
      desc(tickets.updatedAt),
    )
    .limit(Math.min(f.limit ?? 200, 500));
}

export async function getTicketDetail(db: Db, p: Principal, ref: string) {
  requireScope(p, "tasks:read");
  const ticket = await resolveTicket(db, ref);
  const [assignee] = ticket.assigneeId
    ? await db.select().from(actors).where(eq(actors.id, ticket.assigneeId))
    : [];
  const [project] = ticket.projectId
    ? await db.select().from(projects).where(eq(projects.id, ticket.projectId))
    : [];
  const [commentRows, deliverableRows, runRows, activityRows] = await Promise.all([
    db
      .select({ comment: comments, author: actors })
      .from(comments)
      .leftJoin(actors, eq(actors.id, comments.authorId))
      .where(eq(comments.ticketId, ticket.id))
      .orderBy(asc(comments.createdAt)),
    db.select().from(deliverables).where(eq(deliverables.ticketId, ticket.id)).orderBy(asc(deliverables.createdAt)),
    db
      .select({ run: agentRuns, agent: actors })
      .from(agentRuns)
      .innerJoin(actors, eq(actors.id, agentRuns.agentId))
      .where(eq(agentRuns.ticketId, ticket.id))
      .orderBy(desc(agentRuns.createdAt)),
    db
      .select({ activity, actor: actors })
      .from(activity)
      .leftJoin(actors, eq(actors.id, activity.actorId))
      .where(and(eq(activity.entityType, "ticket"), eq(activity.entityId, ticket.id)))
      .orderBy(desc(activity.createdAt))
      .limit(50),
  ]);
  return {
    ticket,
    key: ticketKey(ticket),
    assignee: assignee ?? null,
    project: project ?? null,
    comments: commentRows,
    deliverables: deliverableRows,
    runs: runRows,
    activity: activityRows,
  };
}

// ------------------------------------------------------------------ mutations

export interface TicketInput {
  title: string;
  description?: string;
  acceptance?: string;
  status?: TicketStatus;
  priority?: Priority;
  projectId?: string | null;
  /** project name or id; created if it doesn't exist. null = no project */
  project?: string | null;
  labels?: string[];
  dueAt?: Date | null;
  parentId?: string | null;
}

/** Agents can propose "done" but only the owner closes a ticket: done -> review. */
function gateStatus(p: Principal, status: TicketStatus | undefined): TicketStatus | undefined {
  if (status === "done" && !p.isOwner) return "review";
  return status;
}

export async function createTicket(
  db: Db,
  p: Principal,
  input: TicketInput & { assignee?: string | null; instructions?: string },
) {
  requireScope(p, "tasks:write");
  if (!input.title?.trim()) throw new AppError("title is required");
  const projectId = input.project !== undefined ? await projectIdFor(db, p, input.project) : (input.projectId ?? null);
  const id = newId("tkt");
  const [ticket] = await db
    .insert(tickets)
    .values({
      id,
      title: input.title.trim(),
      description: input.description ?? "",
      acceptance: input.acceptance ?? "",
      status: gateStatus(p, input.status) ?? (input.assignee ? "todo" : "inbox"),
      priority: input.priority ?? "normal",
      projectId,
      labels: input.labels ?? [],
      dueAt: input.dueAt ?? null,
      parentId: input.parentId ?? null,
      createdById: p.actor.id,
    })
    .returning();
  await logActivity(db, { actorId: p.actor.id, entityType: "ticket", entityId: id, action: "created" });
  let run: AgentRun | null = null;
  if (input.assignee) run = (await assignTicket(db, p, id, input.assignee, input.instructions)).run;
  return { ticket, key: ticketKey(ticket), run };
}

export async function updateTicket(db: Db, p: Principal, ref: string, patch: Partial<TicketInput>) {
  requireScope(p, "tasks:write");
  const current = await resolveTicket(db, ref);
  const status = gateStatus(p, patch.status);
  const values: Partial<Ticket> = { updatedAt: new Date() };
  if (patch.project !== undefined) values.projectId = await projectIdFor(db, p, patch.project);
  for (const k of ["title", "description", "acceptance", "priority", "projectId", "labels", "dueAt", "parentId"] as const) {
    if (patch[k] !== undefined) (values as Record<string, unknown>)[k] = patch[k];
  }
  if (status) {
    values.status = status;
    values.completedAt = status === "done" || status === "cancelled" ? new Date() : null;
  }
  const [ticket] = await db.update(tickets).set(values).where(eq(tickets.id, current.id)).returning();
  const changed = Object.keys(values).filter((k) => k !== "updatedAt" && k !== "completedAt");
  await logActivity(db, {
    actorId: p.actor.id,
    entityType: "ticket",
    entityId: current.id,
    action: status && status !== current.status ? "status_changed" : "updated",
    data: { fields: changed, from: current.status, to: status ?? current.status },
  });
  // Closing a ticket cancels any in-flight agent work on it.
  if (status === "done" || status === "cancelled") {
    await db
      .update(agentRuns)
      .set({ status: "cancelled", finishedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(agentRuns.ticketId, current.id), notInArray(agentRuns.status, TERMINAL_RUN_STATUSES)));
  }
  return ticket;
}

/**
 * Permanently delete a ticket. Owner only (like closing): agents prepare, the owner decides.
 * Comments, deliverables and agent runs go with it (FK cascade); links to it are removed and
 * sub-tickets are detached. The activity log keeps a "deleted" entry with the title.
 */
export async function deleteTicket(db: Db, p: Principal, ref: string) {
  requireScope(p, "tasks:write");
  if (!p.isOwner) throw forbidden("only the owner can delete tickets");
  const ticket = await resolveTicket(db, ref);
  await db
    .delete(links)
    .where(or(and(eq(links.fromType, "ticket"), eq(links.fromId, ticket.id)), and(eq(links.toType, "ticket"), eq(links.toId, ticket.id))));
  await db.update(tickets).set({ parentId: null, updatedAt: new Date() }).where(eq(tickets.parentId, ticket.id));
  await db.delete(tickets).where(eq(tickets.id, ticket.id));
  await logActivity(db, {
    actorId: p.actor.id,
    entityType: "ticket",
    entityId: ticket.id,
    action: "deleted",
    data: { key: ticketKey(ticket), title: ticket.title },
  });
  return { key: ticketKey(ticket), deleted: true };
}

/**
 * Assign a ticket. If the assignee is an agent with a push adapter, a run is queued and
 * dispatched right after the request (and retried by the cron sweeper if that fails).
 */
export async function assignTicket(
  db: Db,
  p: Principal,
  ref: string,
  assigneeRef: string | null,
  instructions = "",
) {
  requireScope(p, "tasks:write");
  const ticket = await resolveTicket(db, ref);
  const assignee = assigneeRef ? await resolveActor(db, assigneeRef) : null;
  if (assignee && !assignee.active) throw new AppError(`${assignee.handle} is inactive`);

  // Re-assigning cancels the previous agent's open runs.
  await db
    .update(agentRuns)
    .set({ status: "cancelled", finishedAt: new Date(), updatedAt: new Date() })
    .where(and(eq(agentRuns.ticketId, ticket.id), notInArray(agentRuns.status, TERMINAL_RUN_STATUSES)));

  await db
    .update(tickets)
    .set({
      assigneeId: assignee?.id ?? null,
      status: assignee && ticket.status === "inbox" ? "todo" : ticket.status,
      updatedAt: new Date(),
    })
    .where(eq(tickets.id, ticket.id));
  await logActivity(db, {
    actorId: p.actor.id,
    entityType: "ticket",
    entityId: ticket.id,
    action: "assigned",
    data: { assignee: assignee?.handle ?? null },
  });

  let run: AgentRun | null = null;
  if (assignee?.kind === "agent" && assignee.adapter) {
    [run] = await db
      .insert(agentRuns)
      .values({
        id: newId("run"),
        ticketId: ticket.id,
        agentId: assignee.id,
        adapter: assignee.adapter,
        instructions,
        createdById: p.actor.id,
      })
      .returning();
    await logActivity(db, {
      actorId: p.actor.id,
      entityType: "run",
      entityId: run.id,
      action: "queued",
      data: { ticketId: ticket.id, agent: assignee.handle },
    });
    dispatchSoon(run.id);
  }
  return { ticketId: ticket.id, assignee, run };
}

export async function addComment(
  db: Db,
  p: Principal,
  ref: string,
  body: string,
  kind: CommentKind = "comment",
  runId?: string,
) {
  requireScope(p, "tasks:write");
  if (!body.trim()) throw new AppError("comment body is empty");
  const ticket = await resolveTicket(db, ref);
  const [c] = await db
    .insert(comments)
    .values({ id: newId("cmt"), ticketId: ticket.id, authorId: p.actor.id, body, kind, runId })
    .returning();
  await db.update(tickets).set({ updatedAt: new Date() }).where(eq(tickets.id, ticket.id));
  await logActivity(db, {
    actorId: p.actor.id,
    entityType: "ticket",
    entityId: ticket.id,
    action: "commented",
    data: { kind },
  });
  return c;
}

export async function addDeliverable(
  db: Db,
  p: Principal,
  ref: string,
  d: { title: string; url?: string; content?: string; runId?: string },
) {
  requireScope(p, "tasks:write");
  if (!d.url && !d.content) throw new AppError("deliverable needs a url or content");
  const ticket = await resolveTicket(db, ref);
  const [row] = await db
    .insert(deliverables)
    .values({
      id: newId("dlv"),
      ticketId: ticket.id,
      runId: d.runId,
      createdById: p.actor.id,
      title: d.title,
      url: d.url,
      content: d.content,
    })
    .returning();
  await logActivity(db, {
    actorId: p.actor.id,
    entityType: "ticket",
    entityId: ticket.id,
    action: "deliverable_added",
    data: { title: d.title },
  });
  return row;
}

// ------------------------------------------------------------------ runs (agent side)

/** Open work for the calling agent: its non-terminal runs and assigned tickets. */
export async function listMyWork(db: Db, p: Principal) {
  requireScope(p, "tasks:read");
  const runs = await db
    .select({ run: agentRuns, ticket: tickets })
    .from(agentRuns)
    .innerJoin(tickets, eq(tickets.id, agentRuns.ticketId))
    .where(and(eq(agentRuns.agentId, p.actor.id), notInArray(agentRuns.status, TERMINAL_RUN_STATUSES)))
    .orderBy(asc(agentRuns.createdAt));
  const assigned = await db
    .select()
    .from(tickets)
    .where(and(eq(tickets.assigneeId, p.actor.id), notInArray(tickets.status, ["done", "cancelled"])))
    .orderBy(desc(tickets.updatedAt));
  return { runs, assigned };
}

export async function getRun(db: Db, runId: string) {
  const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
  if (!run) throw notFound(`run ${runId}`);
  return run;
}

/** Maps run outcomes onto the ticket deterministically. */
const TICKET_STATUS_FOR_RUN: Partial<Record<RunStatus, TicketStatus>> = {
  running: "in_progress",
  needs_input: "waiting",
  succeeded: "review",
  failed: "todo",
};

/**
 * Agent reports progress on its run. Agents may only update their own runs;
 * the owner (and system callbacks) may update any.
 */
export async function reportRun(
  db: Db,
  p: Principal | null, // null = trusted system callback (provider webhook / sweeper)
  runId: string,
  update: { status: Exclude<RunStatus, "queued" | "dispatching" | "dispatched">; summary?: string; message?: string },
) {
  const run = await getRun(db, runId);
  if (p && !p.isOwner && run.agentId !== p.actor.id) throw forbidden("not your run");
  if (TERMINAL_RUN_STATUSES.includes(run.status)) {
    throw new AppError(`run is already ${run.status}`, 409, "conflict");
  }
  const now = new Date();
  await db
    .update(agentRuns)
    .set({
      status: update.status,
      summary: update.summary ?? run.summary,
      startedAt: run.startedAt ?? (update.status === "running" ? now : run.startedAt),
      finishedAt: TERMINAL_RUN_STATUSES.includes(update.status) ? now : null,
      updatedAt: now,
    })
    .where(eq(agentRuns.id, runId));

  const actorId = p?.actor.id ?? run.agentId;
  const nextTicketStatus = TICKET_STATUS_FOR_RUN[update.status];
  if (nextTicketStatus) {
    await db.update(tickets).set({ status: nextTicketStatus, updatedAt: now }).where(eq(tickets.id, run.ticketId));
  }
  const note = update.message ?? update.summary;
  if (note) {
    const kind: CommentKind =
      update.status === "needs_input" ? "question" : update.status === "succeeded" ? "result" : "system";
    await db.insert(comments).values({
      id: newId("cmt"),
      ticketId: run.ticketId,
      authorId: actorId,
      body: note,
      kind,
      runId,
    });
  }
  await logActivity(db, {
    actorId,
    entityType: "ticket",
    entityId: run.ticketId,
    action: `run_${update.status}`,
    data: { runId },
  });
  return getRun(db, runId);
}

// ------------------------------------------------------------------ projects

/** Finds a project by id or (case-insensitive) name. */
export async function findProject(db: Db, ref: string) {
  const r = ref.trim();
  const [prj] = await db
    .select()
    .from(projects)
    .where(or(eq(projects.id, r), sql`lower(${projects.name}) = lower(${r})`))
    .limit(1);
  return prj ?? null;
}

async function projectIdFor(db: Db, p: Principal, ref: string | null): Promise<string | null> {
  if (ref === null || !ref.trim()) return null;
  return (await findProject(db, ref))?.id ?? (await createProject(db, p, ref.trim())).id;
}

export async function listProjects(db: Db) {
  return db.select().from(projects).where(eq(projects.archived, false)).orderBy(asc(projects.name));
}

/** Open projects with their count of open (not done/cancelled) tickets, for the Projects page. */
export async function listProjectsWithCounts(db: Db, p: Principal) {
  requireScope(p, "tasks:read");
  const openTickets = sql<number>`count(${tickets.id}) filter (where ${tickets.status} not in ('done', 'cancelled'))`;
  const rows = await db
    .select({ project: projects, openTickets: openTickets.mapWith(Number) })
    .from(projects)
    .leftJoin(tickets, eq(tickets.projectId, projects.id))
    .where(eq(projects.archived, false))
    .groupBy(projects.id)
    .orderBy(asc(projects.name));
  return rows;
}

/** Creates a project. Names are unique case-insensitively; a duplicate is a conflict. */
export async function createProject(db: Db, p: Principal, name: string, description = "") {
  requireScope(p, "tasks:write");
  name = name.trim();
  if (!name) throw new AppError("project name is required");
  if (name.length > 80) throw new AppError("project name is too long (max 80 characters)");
  if (await findProject(db, name)) throw new AppError(`project "${name}" already exists`, 409, "conflict");
  const [row] = await db.insert(projects).values({ id: newId("prj"), name, description: description.trim() }).returning();
  await logActivity(db, { actorId: p.actor.id, entityType: "project", entityId: row.id, action: "created" });
  return row;
}
