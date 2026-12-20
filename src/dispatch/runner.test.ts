import { beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";

vi.mock("@/dispatch/schedule", () => ({ dispatchSoon: vi.fn() }));

import { agentRuns } from "@/db/schema";
import { testDb } from "@/test/db";
import { createTicket, getRun, resolveTicket } from "@/modules/tasks/service";
import { MAX_ATTEMPTS, processRun } from "./runner";

let t: Awaited<ReturnType<typeof testDb>>;
beforeEach(async () => {
  t = await testDb();
  delete process.env.ANTHROPIC_AGENT_ID;
});

const makeDue = (id: string) => t.db.update(agentRuns).set({ nextAttemptAt: new Date(0) }).where(eq(agentRuns.id, id));

describe("processRun", () => {
  it("hands work to an MCP-inbox agent", async () => {
    await t.agent("grok", "mcp_inbox");
    const { run } = await createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    expect((await processRun(t.db, run!.id))?.status).toBe("dispatched");
  });

  it("claims a run only once", async () => {
    await t.agent("grok", "mcp_inbox");
    const { run } = await createTicket(t.db, t.owner, { title: "A", assignee: "grok" });
    await processRun(t.db, run!.id);
    expect(await processRun(t.db, run!.id)).toBeNull();
  });

  it("backs off on adapter errors, then fails the run and reopens the ticket", async () => {
    await t.agent("claude", "claude_managed"); // not configured -> dispatch throws
    const { key, run } = await createTicket(t.db, t.owner, { title: "A", assignee: "claude" });

    const first = await processRun(t.db, run!.id);
    expect(first?.status).toBe("queued");
    expect(first?.attempts).toBe(1);
    expect(first?.lastError).toMatch(/ANTHROPIC_AGENT_ID/);
    expect(first!.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
    expect(await processRun(t.db, run!.id)).toBeNull(); // not due yet

    for (let i = 2; i <= MAX_ATTEMPTS; i++) {
      await makeDue(run!.id);
      await processRun(t.db, run!.id);
    }
    expect((await getRun(t.db, run!.id)).status).toBe("failed");
    expect((await resolveTicket(t.db, key)).status).toBe("todo");
  });
});
