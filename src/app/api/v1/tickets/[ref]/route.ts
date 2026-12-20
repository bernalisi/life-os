import { withPrincipal, readJson } from "@/lib/api";
import { deleteTicket, getTicketDetail, updateTicket } from "@/modules/tasks/service";
import type { Priority, TicketStatus } from "@/db/schema";

export const GET = withPrincipal<{ ref: string }>(async (_req, { db, p, params }) => getTicketDetail(db, p, params.ref));

export const PATCH = withPrincipal<{ ref: string }>(async (req, { db, p, params }) => {
  const b = await readJson<{
    title?: string;
    description?: string;
    acceptance?: string;
    status?: TicketStatus;
    priority?: Priority;
    labels?: string[];
    project?: string | null;
    due_date?: string | null;
  }>(req);
  return updateTicket(db, p, params.ref, {
    ...b,
    dueAt: b.due_date === undefined ? undefined : b.due_date ? new Date(b.due_date) : null,
  });
});

/** Owner tokens only; permanently deletes the ticket. */
export const DELETE = withPrincipal<{ ref: string }>(async (_req, { db, p, params }) => deleteTicket(db, p, params.ref));
