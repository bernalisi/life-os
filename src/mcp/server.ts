import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { actors, PRIORITIES, TICKET_STATUSES } from "@/db/schema";
import type { Principal } from "@/modules/core/tokens";
import * as tasks from "@/modules/tasks/service";
import * as notesSvc from "@/modules/notes/service";
import { AppError } from "@/lib/errors";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };

const ok = (data: unknown): ToolResult => ({
  content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }],
});

/** Wraps a handler: domain errors become tool errors the model can read and recover from. */
function safe<A>(fn: (args: A) => Promise<unknown>) {
  return async (args: A): Promise<ToolResult> => {
    try {
      return ok(await fn(args));
    } catch (e) {
      const msg = e instanceof AppError || e instanceof Error ? e.message : String(e);
      return { content: [{ type: "text", text: `Error: ${msg}` }], isError: true };
    }
  };
}

const ticketRef = z.string().describe('Ticket reference: "T-42", "42" or the ticket id');
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/).describe("ISO date, e.g. 2027-01-15");

/** Compact ticket shape for listings, so agents don't burn context on full rows. */
const P_LABEL: Record<string, string> = { urgent: "P1", high: "P2", normal: "P3", low: "P4" };
const brief = (t: {
  ticket: { number: number; title: string; status: string; priority: string; dueAt: Date | null; labels: string[] };
  assignee?: { handle: string } | null;
  project?: { name: string } | null;
}) => ({
  key: `T-${t.ticket.number}`,
  title: t.ticket.title,
  project: t.project?.name ?? null,
  status: t.ticket.status,
  priority: P_LABEL[t.ticket.priority] ?? t.ticket.priority,
  due: t.ticket.dueAt?.toISOString().slice(0, 10) ?? null,
  assignee: t.assignee?.handle ?? null,
  labels: t.ticket.labels,
});

export function buildMcpServer(db: Db, p: Principal): McpServer {
  const server = new McpServer(
    { name: "life-os", version: "0.1.0" },
    {
      instructions:
        "life-os is the owner's personal task and notes system. Tickets (T-<n>) track any kind of work. " +
        "If you were dispatched a run, report progress with report_run and attach outputs with add_deliverable. " +
        "Only the owner can close tickets: setting status 'done' moves a ticket to 'review'.",
    },
  );
  const can = (s: Parameters<Principal["scopes"]["has"]>[0]) => p.scopes.has(s);

  server.registerTool(
    "whoami",
    { description: "Who you are in life-os and what you may do.", inputSchema: {} },
    safe(async () => ({ handle: p.actor.handle, name: p.actor.name, kind: p.actor.kind, scopes: [...p.scopes] })),
  );

  if (can("tasks:read")) {
    server.registerTool(
      "get_my_work",
      {
        description:
          "Your open agent runs (work pushed to you, with run ids to report on) and tickets assigned to you. Call this first.",
        inputSchema: {},
      },
      safe(async () => {
        const w = await tasks.listMyWork(db, p);
        return {
          runs: w.runs.map(({ run, ticket }) => ({
            run_id: run.id,
            status: run.status,
            ticket: `T-${ticket.number}`,
            title: ticket.title,
            instructions: run.instructions || undefined,
          })),
          assigned_tickets: w.assigned.map((t) => brief({ ticket: t, assignee: p.actor })),
        };
      }),
    );

    server.registerTool(
      "list_tickets",
      {
        description: "List tickets. By default excludes done/cancelled. Sorted by priority, then due date.",
        inputSchema: {
          status: z.array(z.enum(TICKET_STATUSES)).optional(),
          assignee: z.string().optional().describe('Actor handle, e.g. "me", "claude"'),
          project: z.string().optional().describe('Project name, e.g. "Mokaflor"'),
          q: z.string().optional().describe("Text search in title/description"),
          include_closed: z.boolean().optional(),
          limit: z.number().int().min(1).max(200).optional(),
        },
      },
      safe(async (a) =>
        (await tasks.listTickets(db, p, { status: a.status, assignee: a.assignee, project: a.project, q: a.q, includeClosed: a.include_closed, limit: a.limit ?? 50 })).map(brief),
      ),
    );

    server.registerTool(
      "get_ticket",
      { description: "Full ticket: description, definition of done, comments, deliverables, runs.", inputSchema: { ticket: ticketRef } },
      safe(async ({ ticket }) => {
        const d = await tasks.getTicketDetail(db, p, ticket);
        return {
          key: d.key,
          id: d.ticket.id,
          title: d.ticket.title,
          status: d.ticket.status,
          priority: d.ticket.priority,
          due: d.ticket.dueAt,
          labels: d.ticket.labels,
          project: d.project?.name ?? null,
          assignee: d.assignee?.handle ?? null,
          description: d.ticket.description,
          acceptance: d.ticket.acceptance,
          comments: d.comments.map(({ comment, author }) => ({ by: author?.handle ?? "system", kind: comment.kind, at: comment.createdAt, body: comment.body })),
          deliverables: d.deliverables.map((x) => ({ title: x.title, url: x.url, content: x.content })),
          runs: d.runs.map(({ run, agent }) => ({ run_id: run.id, agent: agent.handle, status: run.status, summary: run.summary })),
        };
      }),
    );

    server.registerTool(
      "list_projects",
      { description: "Projects (companies / areas of life) tickets are grouped by.", inputSchema: {} },
      safe(async () => (await tasks.listProjects(db)).map((x) => ({ name: x.name, description: x.description }))),
    );

    server.registerTool(
      "list_actors",
      { description: "People and agents tickets can be assigned to.", inputSchema: {} },
      safe(async () =>
        (await db.select().from(actors).where(eq(actors.active, true)).orderBy(asc(actors.handle))).map((a) => ({
          handle: a.handle,
          name: a.name,
          kind: a.kind,
          push: a.adapter,
        })),
      ),
    );
  }

  if (can("tasks:write")) {
    server.registerTool(
      "create_project",
      {
        description: "Create a project (a company or area of life) to group tickets. Names are unique, case-insensitive.",
        inputSchema: {
          name: z.string().min(1).max(80),
          description: z.string().optional(),
        },
      },
      safe(async (a) => {
        const prj = await tasks.createProject(db, p, a.name, a.description);
        return { id: prj.id, name: prj.name, description: prj.description };
      }),
    );

    server.registerTool(
      "create_ticket",
      {
        description: "Create a ticket. Optionally assign it (assigning to an agent pushes the work to it immediately).",
        inputSchema: {
          title: z.string().min(1),
          description: z.string().optional().describe("Markdown"),
          acceptance: z.string().optional().describe("Definition of done (markdown checklist)"),
          priority: z.enum(PRIORITIES).optional().describe("urgent=P1, high=P2, normal=P3, low=P4"),
          due_date: date.optional(),
          labels: z.array(z.string()).optional(),
          project: z.string().optional().describe("Project name (created if new), e.g. a company or area of life"),
          assignee: z.string().optional().describe('Handle, e.g. "me" or "claude"'),
          instructions: z.string().optional().describe("Extra instructions for the assigned agent"),
        },
      },
      safe(async (a) => {
        const r = await tasks.createTicket(db, p, {
          title: a.title,
          description: a.description,
          acceptance: a.acceptance,
          priority: a.priority,
          dueAt: a.due_date ? new Date(a.due_date) : undefined,
          labels: a.labels,
          project: a.project,
          assignee: a.assignee,
          instructions: a.instructions,
        });
        return { key: r.key, id: r.ticket.id, status: r.ticket.status, run_id: r.run?.id ?? null };
      }),
    );

    server.registerTool(
      "update_ticket",
      {
        description: "Update ticket fields. Setting status 'done' as an agent moves it to 'review' for the owner.",
        inputSchema: {
          ticket: ticketRef,
          title: z.string().optional(),
          description: z.string().optional(),
          acceptance: z.string().optional(),
          status: z.enum(TICKET_STATUSES).optional(),
          priority: z.enum(PRIORITIES).optional().describe("urgent=P1, high=P2, normal=P3, low=P4"),
          due_date: date.nullable().optional(),
          labels: z.array(z.string()).optional(),
          project: z.string().nullable().optional().describe("Project name; null removes it"),
        },
      },
      safe(async (a) => {
        const t = await tasks.updateTicket(db, p, a.ticket, {
          title: a.title,
          description: a.description,
          acceptance: a.acceptance,
          status: a.status,
          priority: a.priority,
          labels: a.labels,
          project: a.project,
          dueAt: a.due_date === undefined ? undefined : a.due_date ? new Date(a.due_date) : null,
        });
        return { key: `T-${t.number}`, status: t.status };
      }),
    );

    // Owner only: agents never see this tool (they prepare, the owner decides).
    if (p.isOwner) {
      server.registerTool(
        "delete_ticket",
        {
          description: "Permanently delete a ticket with its comments, deliverables and runs. Owner only; cannot be undone.",
          inputSchema: { ticket: ticketRef },
        },
        safe(async (a) => tasks.deleteTicket(db, p, a.ticket)),
      );
    }

    server.registerTool(
      "assign_ticket",
      {
        description: "Assign (or unassign with null) a ticket. Assigning to an agent with push enabled dispatches it now.",
        inputSchema: { ticket: ticketRef, assignee: z.string().nullable(), instructions: z.string().optional() },
      },
      safe(async (a) => {
        const r = await tasks.assignTicket(db, p, a.ticket, a.assignee, a.instructions);
        return { assignee: r.assignee?.handle ?? null, run_id: r.run?.id ?? null };
      }),
    );

    server.registerTool(
      "comment_ticket",
      {
        description: "Add a comment to a ticket.",
        inputSchema: { ticket: ticketRef, body: z.string().min(1).describe("Markdown") },
      },
      safe(async (a) => {
        const c = await tasks.addComment(db, p, a.ticket, a.body);
        return { id: c.id };
      }),
    );

    server.registerTool(
      "add_deliverable",
      {
        description: "Attach an output to a ticket: inline markdown content, or a URL (doc, file, PR, email draft...).",
        inputSchema: {
          ticket: ticketRef,
          title: z.string().min(1),
          url: z.string().url().optional(),
          content: z.string().optional(),
          run_id: z.string().optional(),
        },
      },
      safe(async (a) => {
        const d = await tasks.addDeliverable(db, p, a.ticket, { title: a.title, url: a.url, content: a.content, runId: a.run_id });
        return { id: d.id };
      }),
    );

    server.registerTool(
      "report_run",
      {
        description:
          "Report on a run you were dispatched: running (started), needs_input (blocked: put the question in message), succeeded (done: put a summary), failed (with reason).",
        inputSchema: {
          run_id: z.string(),
          status: z.enum(["running", "needs_input", "succeeded", "failed"]),
          summary: z.string().optional().describe("Short summary of what was done"),
          message: z.string().optional().describe("Question for the owner, or details"),
        },
      },
      safe(async (a) => {
        const r = await tasks.reportRun(db, p, a.run_id, { status: a.status, summary: a.summary, message: a.message });
        return { run_id: r.id, status: r.status };
      }),
    );
  }

  if (can("notes:read")) {
    server.registerTool(
      "search_notes",
      { description: "Search notes by text or tag.", inputSchema: { q: z.string().optional(), tag: z.string().optional() } },
      safe(async (a) =>
        (await notesSvc.listNotes(db, p, { q: a.q, tag: a.tag, limit: 50 })).map((n) => ({
          id: n.id,
          title: n.title,
          tags: n.tags,
          updated: n.updatedAt,
          preview: n.body.slice(0, 200),
        })),
      ),
    );
    server.registerTool(
      "get_note",
      { description: "Read a note in full.", inputSchema: { id: z.string() } },
      safe(async ({ id }) => {
        const r = await notesSvc.getNote(db, p, id);
        const linked = await tasks.ticketsByIds(db, r.ticketIds);
        return { ...r.note, tickets: linked.map((t) => `T-${t.number}`) };
      }),
    );
  }

  if (can("notes:write")) {
    server.registerTool(
      "create_note",
      {
        description: "Create a markdown note, optionally linked to a ticket.",
        inputSchema: {
          title: z.string().min(1),
          body: z.string().optional(),
          tags: z.array(z.string()).optional(),
          ticket: ticketRef.optional(),
        },
      },
      safe(async ({ ticket, ...a }) => {
        const ticketId = ticket ? (await tasks.resolveTicket(db, ticket)).id : undefined;
        const n = await notesSvc.createNote(db, p, { ...a, ticketId });
        return { id: n.id };
      }),
    );
    server.registerTool(
      "update_note",
      {
        description: "Edit a note. Use `append` to add to the end without rewriting it.",
        inputSchema: {
          id: z.string(),
          title: z.string().optional(),
          body: z.string().optional(),
          append: z.string().optional(),
          tags: z.array(z.string()).optional(),
        },
      },
      safe(async ({ id, ...patch }) => {
        const n = await notesSvc.updateNote(db, p, id, patch);
        return { id: n.id, updated: n.updatedAt };
      }),
    );
  }

  return server;
}
