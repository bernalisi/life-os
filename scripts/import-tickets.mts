/**
 * Bulk-import tickets from a JSON file:   pnpm import:tickets path/to/tickets.json
 *
 * [
 *   { "project": "Mokaflor", "title": "…", "priority": "P2", "due": "2026-12-22", "description": "…" },
 *   …
 * ]
 * priority: P1..P4 (or urgent/high/normal/low). Projects are created as needed.
 * Safe to re-run: a ticket whose title already exists in the same project is skipped.
 * With the local embedded database, stop `pnpm dev` first (it allows one process at a time).
 */
import { readFileSync } from "node:fs";
import { and, eq, isNull } from "drizzle-orm";
import { createDb } from "../src/db/client";
import { actors, tickets, SCOPES, type Priority, type TicketStatus } from "../src/db/schema";
import { OWNER_ID } from "../src/modules/core/constants";
import { createTicket, findProject } from "../src/modules/tasks/service";

interface Row {
  project?: string;
  title: string;
  description?: string;
  priority?: string;
  due?: string;
  status?: TicketStatus;
  labels?: string[];
}

const PRIORITY: Record<string, Priority> = { p1: "urgent", p2: "high", p3: "normal", p4: "low" };

const file = process.argv[2];
if (!file) {
  console.error("usage: pnpm import:tickets <file.json>");
  process.exit(1);
}
const rows = JSON.parse(readFileSync(file, "utf8")) as Row[];
const db = await createDb();
const [owner] = await db.select().from(actors).where(eq(actors.id, OWNER_ID));
if (!owner) {
  console.error("Run `pnpm db:seed` first.");
  process.exit(1);
}
const p = { actor: owner, scopes: new Set(SCOPES), isOwner: true };

let created = 0;
let skipped = 0;
for (const r of rows) {
  const prj = r.project ? await findProject(db, r.project) : null;
  const [existing] = await db
    .select({ id: tickets.id })
    .from(tickets)
    .where(and(eq(tickets.title, r.title), prj ? eq(tickets.projectId, prj.id) : isNull(tickets.projectId)))
    .limit(1);
  if (existing) {
    skipped++;
    continue;
  }
  const raw = (r.priority ?? "P3").toLowerCase();
  const { key } = await createTicket(db, p, {
    title: r.title,
    description: r.description,
    project: r.project ?? null,
    priority: PRIORITY[raw] ?? (raw as Priority),
    dueAt: r.due ? new Date(`${r.due}T12:00:00`) : null,
    status: r.status ?? "todo",
    labels: r.labels,
  });
  console.log(`+ ${key}  [${r.project ?? "-"}] ${r.title}`);
  created++;
}
console.log(`\n✓ ${created} created, ${skipped} already present`);
process.exit(0);
