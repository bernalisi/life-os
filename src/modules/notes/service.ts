import { and, desc, eq, ilike, or, arrayContains, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { links, notes } from "@/db/schema";
import { newId } from "@/lib/ids";
import { AppError, notFound } from "@/lib/errors";
import { logActivity } from "@/modules/core/activity";
import { requireScope } from "@/modules/core/authz";
import type { Principal } from "@/modules/core/tokens";

export async function listNotes(db: Db, p: Principal, f: { q?: string; tag?: string; limit?: number } = {}) {
  requireScope(p, "notes:read");
  const where: SQL[] = [];
  if (f.q) where.push(or(ilike(notes.title, `%${f.q}%`), ilike(notes.body, `%${f.q}%`))!);
  if (f.tag) where.push(arrayContains(notes.tags, [f.tag]));
  return db
    .select()
    .from(notes)
    .where(where.length ? and(...where) : undefined)
    .orderBy(desc(notes.pinned), desc(notes.updatedAt))
    .limit(Math.min(f.limit ?? 100, 500));
}

export async function getNote(db: Db, p: Principal, id: string) {
  requireScope(p, "notes:read");
  const [note] = await db.select().from(notes).where(eq(notes.id, id));
  if (!note) throw notFound(`note ${id}`);
  // Cross-module relations go through core `links`; callers resolve ticket ids via the tasks module.
  const linked = await db
    .select({ id: links.toId })
    .from(links)
    .where(and(eq(links.fromType, "note"), eq(links.fromId, id), eq(links.toType, "ticket")));
  return { note, ticketIds: linked.map((l) => l.id) };
}

export async function createNote(
  db: Db,
  p: Principal,
  input: { title: string; body?: string; tags?: string[]; ticketId?: string },
) {
  requireScope(p, "notes:write");
  if (!input.title?.trim()) throw new AppError("title is required");
  const [note] = await db
    .insert(notes)
    .values({
      id: newId("note"),
      title: input.title.trim(),
      body: input.body ?? "",
      tags: input.tags ?? [],
      createdById: p.actor.id,
    })
    .returning();
  await logActivity(db, { actorId: p.actor.id, entityType: "note", entityId: note.id, action: "created" });
  if (input.ticketId) await linkNoteToTicket(db, p, note.id, input.ticketId);
  return note;
}

export async function updateNote(
  db: Db,
  p: Principal,
  id: string,
  patch: { title?: string; body?: string; tags?: string[]; pinned?: boolean; append?: string },
) {
  requireScope(p, "notes:write");
  const [current] = await db.select().from(notes).where(eq(notes.id, id));
  if (!current) throw notFound(`note ${id}`);
  const body =
    patch.append !== undefined ? `${current.body}${current.body ? "\n\n" : ""}${patch.append}` : patch.body;
  const [note] = await db
    .update(notes)
    .set({
      title: patch.title ?? current.title,
      body: body ?? current.body,
      tags: patch.tags ?? current.tags,
      pinned: patch.pinned ?? current.pinned,
      updatedAt: new Date(),
    })
    .where(eq(notes.id, id))
    .returning();
  await logActivity(db, { actorId: p.actor.id, entityType: "note", entityId: id, action: "updated" });
  return note;
}

/** `ticketId` must be an existing ticket id (resolve "T-42" with the tasks module first). */
export async function linkNoteToTicket(db: Db, p: Principal, noteId: string, ticketId: string) {
  requireScope(p, "notes:write");
  await db
    .insert(links)
    .values({ fromType: "note", fromId: noteId, toType: "ticket", toId: ticketId })
    .onConflictDoNothing();
}

export async function deleteNote(db: Db, p: Principal, id: string) {
  requireScope(p, "notes:write");
  await db.delete(links).where(and(eq(links.fromType, "note"), eq(links.fromId, id)));
  await db.delete(notes).where(eq(notes.id, id));
  await logActivity(db, { actorId: p.actor.id, entityType: "note", entityId: id, action: "deleted" });
}
