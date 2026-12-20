"use server";

import { isClaudeActor } from "@/components/actor-icon";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { actors, ADAPTERS, PRIORITIES, SCOPES, TICKET_STATUSES, type AdapterType, type Priority, type Scope, type TicketStatus } from "@/db/schema";
import { requireOwner } from "@/modules/core/session";
import { createApiToken, revokeApiToken } from "@/modules/core/tokens";
import { logActivity } from "@/modules/core/activity";
import * as tasks from "@/modules/tasks/service";
import * as notes from "@/modules/notes/service";
import { cancelRun, retryRun } from "@/dispatch/runner";
import { newId } from "@/lib/ids";
import { AppError } from "@/lib/errors";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const oneOf = <T extends string>(v: string, list: readonly T[]) => (list as readonly string[]).includes(v) ? (v as T) : undefined;
const dateOrNull = (v: string) => (v ? new Date(v) : null);
const labels = (v: string) => v.split(",").map((s) => s.trim()).filter(Boolean);

async function ctx() {
  return { db: await getDb(), p: await requireOwner() };
}

// ---------------------------------------------------------------- tickets

/** What the New ticket dialog (C) offers: active people and agents, open projects. */
export async function newTicketOptionsAction() {
  const { db } = await ctx();
  const [people, projects] = await Promise.all([
    db.select().from(actors).where(eq(actors.active, true)).orderBy(asc(actors.kind), asc(actors.handle)),
    tasks.listProjects(db),
  ]);
  return {
    people: people.map((a) => ({ handle: a.handle, name: a.name, agent: a.kind === "agent", claude: isClaudeActor(a) })),
    projects: projects.map((x) => x.name),
  };
}

export type NewTicket = {
  title: string;
  description: string;
  priority: Priority;
  /** Handle, or null for unassigned. */
  assignee: string | null;
  /** Project name; an unknown name creates the project. */
  project: string | null;
  /** yyyy-mm-dd */
  due: string | null;
};

/** The New ticket dialog (C). Returns expected errors instead of throwing so the dialog keeps its input. */
export async function createTicketAction(input: NewTicket): Promise<{ key?: string; error?: string }> {
  const { db, p } = await ctx();
  if (input.due !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.due)) return { error: "Invalid date" };
  try {
    const r = await tasks.createTicket(db, p, {
      title: String(input.title ?? ""),
      description: String(input.description ?? "").trim(),
      priority: oneOf<Priority>(input.priority, PRIORITIES),
      dueAt: dateOrNull(input.due ?? ""),
      project: input.project?.trim() || null,
      assignee: input.assignee || null,
    });
    revalidatePath("/");
    return { key: r.key };
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
}

export async function updateTicketAction(ref: string, f: FormData) {
  const { db, p } = await ctx();
  await tasks.updateTicket(db, p, ref, {
    title: str(f, "title"),
    description: str(f, "description"),
    acceptance: str(f, "acceptance"),
    status: oneOf<TicketStatus>(str(f, "status"), TICKET_STATUSES),
    priority: oneOf<Priority>(str(f, "priority"), PRIORITIES),
    dueAt: dateOrNull(str(f, "due")),
    labels: labels(str(f, "labels")),
    project: str(f, "project") || null,
  });
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
}

export async function setStatusAction(ref: string, status: TicketStatus) {
  const { db, p } = await ctx();
  await tasks.updateTicket(db, p, ref, { status });
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
}

/** Board drag and drop: returns expected errors instead of throwing so the card can snap back. */
export async function moveTicketAction(ref: string, status: TicketStatus): Promise<{ error?: string }> {
  const { db, p } = await ctx();
  if (!oneOf<TicketStatus>(status, TICKET_STATUSES)) return { error: "Unknown status" };
  try {
    await tasks.updateTicket(db, p, ref, { status });
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
  return {};
}

/** Keyboard shortcuts on a ticket (P, S, A, T). Returns expected errors instead of throwing. */
export type TicketChange =
  | { kind: "priority"; priority: Priority }
  | { kind: "status"; status: TicketStatus }
  | { kind: "assignee"; handle: string | null }
  | { kind: "due"; day: string | null };

export async function quickUpdateTicketAction(ref: string, change: TicketChange): Promise<{ error?: string }> {
  const { db, p } = await ctx();
  try {
    if (change.kind === "priority") {
      if (!oneOf<Priority>(change.priority, PRIORITIES)) return { error: "Unknown priority" };
      await tasks.updateTicket(db, p, ref, { priority: change.priority });
    } else if (change.kind === "status") {
      if (!oneOf<TicketStatus>(change.status, TICKET_STATUSES)) return { error: "Unknown status" };
      await tasks.updateTicket(db, p, ref, { status: change.status });
    } else if (change.kind === "assignee") {
      await tasks.assignTicket(db, p, ref, change.handle);
    } else if (change.kind === "due") {
      if (change.day !== null && !/^\d{4}-\d{2}-\d{2}$/.test(change.day)) return { error: "Invalid date" };
      await tasks.updateTicket(db, p, ref, { dueAt: dateOrNull(change.day ?? "") });
    }
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
  return {};
}

export async function deleteTicketAction(ref: string): Promise<{ error?: string }> {
  const { db, p } = await ctx();
  try {
    await tasks.deleteTicket(db, p, ref);
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
  revalidatePath("/");
  return {};
}

export async function assignAction(ref: string, f: FormData) {
  const { db, p } = await ctx();
  await tasks.assignTicket(db, p, ref, str(f, "assignee") || null, str(f, "instructions"));
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
}

export async function commentAction(ref: string, f: FormData) {
  const { db, p } = await ctx();
  await tasks.addComment(db, p, ref, str(f, "body"));
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
}

export async function retryRunAction(ref: string, runId: string) {
  const { db } = await ctx();
  await retryRun(db, runId);
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
}

export async function cancelRunAction(ref: string, runId: string) {
  const { db, p } = await ctx();
  await cancelRun(db, runId, p.actor.id);
  revalidatePath(`/tickets/${ref}`);
  revalidatePath("/");
}

// ---------------------------------------------------------------- projects

/** Projects page form. Returns expected errors (blank, duplicate) so the form keeps its input. */
export async function createProjectAction(_prev: unknown, f: FormData): Promise<{ ok?: boolean; error?: string }> {
  const { db, p } = await ctx();
  try {
    await tasks.createProject(db, p, str(f, "name"), str(f, "description"));
  } catch (e) {
    if (e instanceof AppError) return { error: e.message };
    throw e;
  }
  revalidatePath("/projects");
  revalidatePath("/");
  return { ok: true };
}

// ---------------------------------------------------------------- notes

export async function createNoteAction(f: FormData) {
  const { db, p } = await ctx();
  const n = await notes.createNote(db, p, { title: str(f, "title") || "Untitled", tags: labels(str(f, "tags")) });
  redirect(`/notes/${n.id}`);
}

export async function updateNoteAction(id: string, f: FormData) {
  const { db, p } = await ctx();
  await notes.updateNote(db, p, id, {
    title: str(f, "title"),
    body: String(f.get("body") ?? ""),
    tags: labels(str(f, "tags")),
    pinned: f.get("pinned") === "on",
  });
  const ticket = str(f, "link_ticket");
  if (ticket) await notes.linkNoteToTicket(db, p, id, (await tasks.resolveTicket(db, ticket)).id);
  revalidatePath(`/notes/${id}`);
}

export async function deleteNoteAction(id: string) {
  const { db, p } = await ctx();
  await notes.deleteNote(db, p, id);
  redirect("/notes");
}

// ---------------------------------------------------------------- agents & tokens

export async function saveAgentAction(f: FormData) {
  const { db, p } = await ctx();
  const id = str(f, "id");
  let config: Record<string, unknown> = {};
  const rawConfig = str(f, "config");
  if (rawConfig) {
    try {
      config = JSON.parse(rawConfig);
    } catch {
      throw new Error("Config must be valid JSON");
    }
  }
  const values = {
    name: str(f, "name"),
    handle: str(f, "handle").toLowerCase().replace(/[^a-z0-9_-]/g, ""),
    adapter: oneOf<AdapterType>(str(f, "adapter"), ADAPTERS) ?? null,
    instructions: str(f, "instructions"),
    active: f.get("active") === "on",
    config,
    updatedAt: new Date(),
  };
  if (!values.name || !values.handle) throw new Error("name and handle are required");
  if (id) {
    await db.update(actors).set(values).where(eq(actors.id, id));
  } else {
    const newActorId = newId("act");
    await db.insert(actors).values({ id: newActorId, kind: "agent", ...values });
    await logActivity(db, { actorId: p.actor.id, entityType: "actor", entityId: newActorId, action: "created" });
  }
  revalidatePath("/agents");
}

export async function createTokenAction(_prev: unknown, f: FormData): Promise<{ token?: string; error?: string }> {
  const { db, p } = await ctx();
  const actorId = str(f, "actor_id");
  const scopes = SCOPES.filter((s) => f.get(`scope:${s}`) === "on") as Scope[];
  if (!scopes.length) return { error: "Pick at least one scope" };
  const { id, token } = await createApiToken(db, actorId, str(f, "name") || "token", scopes);
  await logActivity(db, { actorId: p.actor.id, entityType: "token", entityId: id, action: "created", data: { actorId, scopes } });
  revalidatePath("/agents");
  return { token };
}

export async function revokeTokenAction(id: string) {
  const { db, p } = await ctx();
  await revokeApiToken(db, id);
  await logActivity(db, { actorId: p.actor.id, entityType: "token", entityId: id, action: "revoked" });
  revalidatePath("/agents");
}
