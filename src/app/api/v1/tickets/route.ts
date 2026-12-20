import { withPrincipal, readJson } from "@/lib/api";
import { createTicket, listTickets } from "@/modules/tasks/service";
import { TICKET_STATUSES, type Priority, type TicketStatus } from "@/db/schema";

export const GET = withPrincipal(async (req, { db, p }) => {
  const u = new URL(req.url);
  const status = u.searchParams.getAll("status").filter((s): s is TicketStatus => (TICKET_STATUSES as readonly string[]).includes(s));
  const rows = await listTickets(db, p, {
    status,
    assignee: u.searchParams.get("assignee") ?? undefined,
    project: u.searchParams.get("project") ?? undefined,
    q: u.searchParams.get("q") ?? undefined,
    includeClosed: u.searchParams.get("include_closed") === "true",
  });
  return { tickets: rows.map((r) => ({ ...r.ticket, key: `T-${r.ticket.number}`, assignee: r.assignee?.handle ?? null, project: r.project?.name ?? null })) };
});

export const POST = withPrincipal(async (req, { db, p }) => {
  const b = await readJson<{
    title: string;
    description?: string;
    acceptance?: string;
    priority?: Priority;
    due_date?: string;
    labels?: string[];
    project?: string;
    assignee?: string;
    instructions?: string;
  }>(req);
  const r = await createTicket(db, p, {
    title: b.title,
    description: b.description,
    acceptance: b.acceptance,
    priority: b.priority,
    labels: b.labels,
    project: b.project,
    dueAt: b.due_date ? new Date(b.due_date) : undefined,
    assignee: b.assignee,
    instructions: b.instructions,
  });
  return Response.json({ key: r.key, ticket: r.ticket, run: r.run }, { status: 201 });
});
