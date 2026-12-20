import { beforeEach, describe, expect, it, vi } from "vitest";

// Dispatch is exercised separately; here we only check that a run is queued.
vi.mock("@/dispatch/schedule", () => ({ dispatchSoon: vi.fn() }));

import { dispatchSoon } from "@/dispatch/schedule";
import { testDb } from "@/test/db";
import { agentRuns, comments, links } from "@/db/schema";
import * as tasks from "./service";

let t: Awaited<ReturnType<typeof testDb>>;
beforeEach(async () => {
  t = await testDb();
  vi.mocked(dispatchSoon).mockClear();
});

describe("projects", () => {
  it("creates a project and rejects blank or duplicate names", async () => {
    const prj = await tasks.createProject(t.db, t.owner, "  Mokaflor  ", "Coffee company");
    expect(prj.name).toBe("Mokaflor");
    expect(prj.description).toBe("Coffee company");
    await expect(tasks.createProject(t.db, t.owner, "   ")).rejects.toThrow(/required/);
    await expect(tasks.createProject(t.db, t.owner, "MOKAFLOR")).rejects.toMatchObject({ status: 409 });
    expect((await tasks.listProjects(t.db)).map((x) => x.name)).toEqual(["Mokaflor"]);
  });

  it("needs tasks:write to create", async () => {
    const reader = await t.agent("reader", null, ["tasks:read"]);
    await expect(tasks.createProject(t.db, reader, "X")).rejects.toMatchObject({ status: 403 });
  });

  it("lists projects with their open ticket counts", async () => {
    await tasks.createProject(t.db, t.owner, "Empty");
    await tasks.createTicket(t.db, t.owner, { title: "A", project: "Home" });
    const { key } = await tasks.createTicket(t.db, t.owner, { title: "B", project: "Home" });
    await tasks.updateTicket(t.db, t.owner, key, { status: "done" });
    const rows = await tasks.listProjectsWithCounts(t.db, t.owner);
    expect(rows.map((r) => [r.project.name, r.openTickets])).toEqual([["Empty", 0], ["Home", 1]]);
  });
});

describe("tickets", () => {
  it("resolves T-<n>, <n> and ids", async () => {
    const { ticket } = await tasks.createTicket(t.db, t.owner, { title: "A" });
    for (const ref of [`T-${ticket.number}`, `t-${ticket.number}`, String(ticket.number), ticket.id]) {
      expect((await tasks.resolveTicket(t.db, ref)).id).toBe(ticket.id);
    }
  });

  it("new tickets land in inbox, or todo when assigned", async () => {
    expect((await tasks.createTicket(t.db, t.owner, { title: "A" })).ticket.status).toBe("inbox");
    await t.agent("grok");
    expect((await tasks.createTicket(t.db, t.owner, { title: "B", assignee: "grok" })).ticket.status).toBe("todo");
  });

  it("creates projects by name, case-insensitively reused", async () => {
    const a = await tasks.createTicket(t.db, t.owner, { title: "A", project: "Mokaflor" });
    const b = await tasks.createTicket(t.db, t.owner, { title: "B", project: "mokaflor" });
    expect(a.ticket.projectId).toBeTruthy();
    expect(b.ticket.projectId).toBe(a.ticket.projectId);
    expect(await tasks.listTickets(t.db, t.owner, { project: "MOKAFLOR" })).toHaveLength(2);
  });

  it("filters by several projects and assignees at once", async () => {
    await t.agent("grok");
    await tasks.createTicket(t.db, t.owner, { title: "A", project: "Alpha", assignee: "grok" });
    await tasks.createTicket(t.db, t.owner, { title: "B", project: "Beta", assignee: "me" });
    await tasks.createTicket(t.db, t.owner, { title: "C", project: "Gamma" });
    const titles = async (f: tasks.TicketFilter) => (await tasks.listTickets(t.db, t.owner, f)).map((r) => r.ticket.title).sort();
    expect(await titles({ project: ["Alpha", "beta"] })).toEqual(["A", "B"]);
    expect(await titles({ project: ["Alpha", "Nope"] })).toEqual(["A"]);
    expect(await titles({ project: ["Nope"] })).toEqual([]);
    expect(await titles({ assignee: ["grok", "me"] })).toEqual(["A", "B"]);
    expect(await titles({ project: ["Alpha", "Beta"], assignee: ["me"] })).toEqual(["B"]);
  });

  it("only the owner can close a ticket: an agent's 'done' becomes 'review'", async () => {
    const grok = await t.agent("grok");
    const { key } = await tasks.createTicket(t.db, t.owner, { title: "A" });
    expect((await tasks.updateTicket(t.db, grok, key, { status: "done" })).status).toBe("review");
    expect((await tasks.updateTicket(t.db, t.owner, key, { status: "done" })).status).toBe("done");
  });

  it("only the owner can delete a ticket; its comments and links go with it", async () => {
    const grok = await t.agent("grok");
    const { ticket, key } = await tasks.createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    const child = await tasks.createTicket(t.db, t.owner, { title: "B", parentId: ticket.id });
    await tasks.addComment(t.db, t.owner, key, "hello");
    await t.db.insert(links).values({ fromType: "note", fromId: "note_x", toType: "ticket", toId: ticket.id });

    await expect(tasks.deleteTicket(t.db, grok, key)).rejects.toThrow(/only the owner/);
    expect(await tasks.deleteTicket(t.db, t.owner, key)).toEqual({ key, deleted: true });

    await expect(tasks.resolveTicket(t.db, key)).rejects.toThrow();
    expect(await t.db.select().from(comments)).toHaveLength(0);
    expect(await t.db.select().from(agentRuns)).toHaveLength(0);
    expect(await t.db.select().from(links)).toHaveLength(0);
    expect((await tasks.resolveTicket(t.db, child.key)).parentId).toBeNull();
  });

  it("enforces scopes", async () => {
    const reader = await t.agent("reader", "mcp_inbox", ["tasks:read"]);
    await expect(tasks.createTicket(t.db, reader, { title: "A" })).rejects.toThrow(/tasks:write/);
  });
});

describe("agent runs", () => {
  it("assigning to a push agent queues a run and dispatches it", async () => {
    await t.agent("grok");
    const { run } = await tasks.createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    expect(run?.status).toBe("queued");
    expect(dispatchSoon).toHaveBeenCalledWith(run!.id);
  });

  it("assigning to a human queues nothing", async () => {
    const { run } = await tasks.createTicket(t.db, t.owner, { title: "A", assignee: "me" });
    expect(run).toBeNull();
    expect(dispatchSoon).not.toHaveBeenCalled();
  });

  it("maps run reports onto the ticket status and records the result", async () => {
    const grok = await t.agent("grok");
    const { key, run } = await tasks.createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    const status = async () => (await tasks.resolveTicket(t.db, key)).status;

    await tasks.reportRun(t.db, grok, run!.id, { status: "running" });
    expect(await status()).toBe("in_progress");
    await tasks.reportRun(t.db, grok, run!.id, { status: "needs_input", message: "Which template?" });
    expect(await status()).toBe("waiting");
    await tasks.reportRun(t.db, grok, run!.id, { status: "succeeded", summary: "Draft ready" });
    expect(await status()).toBe("review");

    const d = await tasks.getTicketDetail(t.db, t.owner, key);
    expect(d.comments.map((c) => c.comment.kind)).toEqual(["question", "result"]);
    await expect(tasks.reportRun(t.db, grok, run!.id, { status: "failed" })).rejects.toThrow(/already succeeded/);
  });

  it("agents can only report on their own runs", async () => {
    await t.agent("grok");
    const other = await t.agent("other");
    const { run } = await tasks.createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    await expect(tasks.reportRun(t.db, other, run!.id, { status: "running" })).rejects.toThrow(/not your run/);
  });

  it("re-assigning or closing cancels open runs", async () => {
    await t.agent("grok");
    await t.agent("claude");
    const { key, run } = await tasks.createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    const second = (await tasks.assignTicket(t.db, t.owner, key, "claude")).run!;
    expect((await tasks.getRun(t.db, run!.id)).status).toBe("cancelled");
    await tasks.updateTicket(t.db, t.owner, key, { status: "done" });
    expect((await tasks.getRun(t.db, second.id)).status).toBe("cancelled");
  });
});
