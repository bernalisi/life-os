import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/dispatch/schedule", () => ({ dispatchSoon: vi.fn() }));

import { testDb } from "@/test/db";
import { actors } from "@/db/schema";
import { eq } from "drizzle-orm";
import { createTicket, getRun, resolveTicket } from "@/modules/tasks/service";
import { processRun } from "@/dispatch/runner";
import { fireRoutine, ROUTINE_TEXT_LIMIT, ROUTINES_API, routineText } from "./claude-routine";

const TOKEN = "sk-ant-oat01-test-token";
const fetchMock = vi.fn();

function ok(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  process.env.CLAUDE_ROUTINE_ID = "trig_01abc";
  process.env.CLAUDE_ROUTINE_TOKEN = TOKEN;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.CLAUDE_ROUTINE_ID;
  delete process.env.CLAUDE_ROUTINE_TOKEN;
  delete process.env.MY_ROUTINE_TOKEN;
});

describe("fireRoutine", () => {
  it("posts to the routine's fire endpoint and returns the session", async () => {
    fetchMock.mockResolvedValue(
      ok({ type: "routine_fire", claude_code_session_id: "session_01X", claude_code_session_url: "https://claude.ai/code/session_01X" }),
    );
    const s = await fireRoutine({ routineId: "trig_01abc", token: TOKEN, text: "hello" });
    expect(s).toEqual({ sessionId: "session_01X", sessionUrl: "https://claude.ai/code/session_01X" });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${ROUTINES_API}/trig_01abc/fire`);
    expect(init.method).toBe("POST");
    expect(init.headers.authorization).toBe(`Bearer ${TOKEN}`);
    expect(init.headers["anthropic-version"]).toBeTruthy();
    expect(JSON.parse(init.body)).toEqual({ text: "hello" });
  });

  it("reports API errors without leaking the token", async () => {
    fetchMock.mockResolvedValue(
      new Response(JSON.stringify({ type: "error", error: { type: "rate_limit_error", message: "hourly limit" } }), {
        status: 429,
        headers: { "retry-after": "120" },
      }),
    );
    const err = await fireRoutine({ routineId: "trig_01abc", token: TOKEN }).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toMatch(/HTTP 429 \(rate_limit_error: hourly limit\), retry after 120s/);
    expect((err as Error).message).not.toContain(TOKEN);
  });

  it("rejects routine ids that are not trig_ ids", async () => {
    await expect(fireRoutine({ routineId: "../../v1/messages", token: TOKEN })).rejects.toThrow(/trig_/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails when the response has no session id", async () => {
    fetchMock.mockResolvedValue(ok({ type: "routine_fire" }));
    await expect(fireRoutine({ routineId: "trig_01abc", token: TOKEN })).rejects.toThrow(/no session id/);
  });
});

describe("routineText", () => {
  it("appends the routine guidance with the run id", () => {
    const text = routineText("# Task T-1: A", "run_1", "T-1");
    expect(text.startsWith("# Task T-1: A")).toBe(true);
    expect(text).toContain("/api/v1/runs/run_1/report");
    expect(text).toContain("Never commit the owner's data");
  });

  it("truncates long briefs to the API limit but keeps the guidance", () => {
    const text = routineText("x".repeat(ROUTINE_TEXT_LIMIT * 2), "run_1", "T-7");
    expect(text.length).toBeLessThanOrEqual(ROUTINE_TEXT_LIMIT);
    expect(text).toContain("read the full ticket T-7 with get_ticket");
    expect(text).toContain("## Running as a Claude Code routine");
  });
});

describe("claude_routine dispatch", () => {
  it("starts a session for an assigned ticket and marks it in progress", async () => {
    const t = await testDb();
    await t.agent("claude", "claude_routine");
    fetchMock.mockResolvedValue(
      ok({ type: "routine_fire", claude_code_session_id: "session_01Y", claude_code_session_url: "https://claude.ai/code/session_01Y" }),
    );
    const { key, run } = await createTicket(t.db, t.owner, { title: "Draft the offer", assignee: "claude" });

    const updated = await processRun(t.db, run!.id);
    expect(updated?.status).toBe("running");
    expect(updated?.externalId).toBe("session_01Y");
    expect(updated?.externalUrl).toBe("https://claude.ai/code/session_01Y");
    expect((await resolveTicket(t.db, key)).status).toBe("in_progress");

    const body = JSON.parse(fetchMock.mock.calls[0][1].body) as { text: string };
    expect(body.text).toContain("Draft the offer");
    expect(body.text).toContain(run!.id);
  });

  it("uses the agent's own routine id and token env var", async () => {
    const t = await testDb();
    await t.agent("claude", "claude_routine");
    await t.db
      .update(actors)
      .set({ config: { routineId: "trig_02other", tokenEnv: "MY_ROUTINE_TOKEN" } })
      .where(eq(actors.id, "act_claude"));
    process.env.MY_ROUTINE_TOKEN = "sk-ant-oat01-other";
    fetchMock.mockResolvedValue(ok({ claude_code_session_id: "session_01Z" }));
    const { run } = await createTicket(t.db, t.owner, { title: "A", assignee: "claude" });

    const updated = await processRun(t.db, run!.id);
    expect(updated?.externalUrl).toBe("https://claude.ai/code/session_01Z");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${ROUTINES_API}/trig_02other/fire`);
    expect(init.headers.authorization).toBe("Bearer sk-ant-oat01-other");
  });

  it("queues a retry when the token is missing", async () => {
    const t = await testDb();
    await t.agent("claude", "claude_routine");
    delete process.env.CLAUDE_ROUTINE_TOKEN;
    const { run } = await createTicket(t.db, t.owner, { title: "A", assignee: "claude" });

    const updated = await processRun(t.db, run!.id);
    expect(updated?.status).toBe("queued");
    expect((await getRun(t.db, run!.id)).lastError).toMatch(/CLAUDE_ROUTINE_TOKEN is not set/);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
