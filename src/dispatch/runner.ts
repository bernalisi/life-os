import { and, eq, inArray, lt, lte } from "drizzle-orm";
import type { Db } from "@/db/client";
import { actors, agentRuns, comments, tickets, type AgentRun } from "@/db/schema";
import { newId } from "@/lib/ids";
import { logActivity } from "@/modules/core/activity";
import { reportRun } from "@/modules/tasks/service";
import { adapters } from "./adapters";
import { buildBrief } from "./brief";

export const MAX_ATTEMPTS = 5;
const backoffMs = (attempt: number) => Math.min(60_000 * 2 ** (attempt - 1), 60 * 60_000); // 1m,2m,4m,8m...

/**
 * Deterministic push: claim the row atomically (only one worker wins), call the adapter,
 * record the outcome. Failures are retried with exponential backoff up to MAX_ATTEMPTS.
 */
export async function processRun(db: Db, runId: string): Promise<AgentRun | null> {
  const now = new Date();
  const [run] = await db
    .update(agentRuns)
    .set({ status: "dispatching", updatedAt: now })
    .where(and(eq(agentRuns.id, runId), eq(agentRuns.status, "queued"), lte(agentRuns.nextAttemptAt, now)))
    .returning();
  if (!run) return null; // someone else claimed it, or not due yet

  const attempts = run.attempts + 1;
  const [ticket] = await db.select().from(tickets).where(eq(tickets.id, run.ticketId));
  const [agent] = await db.select().from(actors).where(eq(actors.id, run.agentId));
  try {
    if (!ticket || !agent) throw new Error("ticket or agent missing");
    const adapter = adapters[run.adapter];
    if (!adapter) throw new Error(`unknown adapter ${run.adapter}`);
    const result = await adapter.dispatch({ run, ticket, agent, brief: buildBrief(run, ticket, agent) });
    const [updated] = await db
      .update(agentRuns)
      .set({
        status: result.status,
        attempts,
        externalId: result.externalId ?? null,
        externalUrl: result.externalUrl ?? null,
        startedAt: result.status === "running" ? new Date() : null,
        lastError: null,
        updatedAt: new Date(),
      })
      .where(eq(agentRuns.id, run.id))
      .returning();
    if (result.status === "running") {
      await db.update(tickets).set({ status: "in_progress", updatedAt: new Date() }).where(eq(tickets.id, run.ticketId));
    }
    await logActivity(db, {
      actorId: null,
      entityType: "ticket",
      entityId: run.ticketId,
      action: "run_dispatched",
      data: { runId: run.id, agent: agent.handle, externalId: result.externalId },
    });
    return updated;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const giveUp = attempts >= MAX_ATTEMPTS;
    const [updated] = await db
      .update(agentRuns)
      .set({
        status: giveUp ? "failed" : "queued",
        attempts,
        lastError: message,
        nextAttemptAt: new Date(Date.now() + backoffMs(attempts)),
        finishedAt: giveUp ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(eq(agentRuns.id, run.id))
      .returning();
    if (giveUp && ticket) {
      await db.insert(comments).values({
        id: newId("cmt"),
        ticketId: ticket.id,
        kind: "system",
        runId: run.id,
        body: `Dispatch to ${agent?.handle ?? run.agentId} failed after ${attempts} attempts: ${message}`,
      });
      await db.update(tickets).set({ status: "todo", updatedAt: new Date() }).where(eq(tickets.id, ticket.id));
    }
    console.error(`[dispatch] run ${run.id} attempt ${attempts} failed: ${message}`);
    return updated;
  }
}

/**
 * The sweeper, called by cron (Vercel Cron / Cloud Scheduler) every few minutes:
 *  1. dispatch due queued runs (retries, or ones whose after() never ran)
 *  2. requeue runs stuck in "dispatching" (process died mid-push; adapters must be idempotent on run.id)
 *  3. ask providers about runs the agent went silent on
 */
export async function sweep(db: Db) {
  const now = Date.now();
  const stale = new Date(now - 15 * 60_000);
  const requeued = await db
    .update(agentRuns)
    .set({ status: "queued", nextAttemptAt: new Date(), updatedAt: new Date() })
    .where(and(eq(agentRuns.status, "dispatching"), lt(agentRuns.updatedAt, stale)))
    .returning({ id: agentRuns.id });

  const due = await db
    .select({ id: agentRuns.id })
    .from(agentRuns)
    .where(and(eq(agentRuns.status, "queued"), lte(agentRuns.nextAttemptAt, new Date())))
    .limit(25);
  const dispatched: string[] = [];
  for (const r of due) if (await processRun(db, r.id)) dispatched.push(r.id);

  const silent = await db
    .select({ run: agentRuns, agent: actors })
    .from(agentRuns)
    .innerJoin(actors, eq(actors.id, agentRuns.agentId))
    .where(and(inArray(agentRuns.status, ["dispatched", "running"]), lt(agentRuns.updatedAt, new Date(now - 10 * 60_000))))
    .limit(25);
  const reconciled: string[] = [];
  for (const { run, agent } of silent) {
    const adapter = adapters[run.adapter];
    if (!adapter?.reconcile) continue;
    try {
      const r = await adapter.reconcile(run, agent);
      if (r) {
        await reportRun(db, null, run.id, { status: r.status, message: r.message });
        reconciled.push(run.id);
      } else {
        await db.update(agentRuns).set({ updatedAt: new Date() }).where(eq(agentRuns.id, run.id));
      }
    } catch (e) {
      console.error(`[sweep] reconcile ${run.id}`, e);
    }
  }
  return { requeued: requeued.map((r) => r.id), dispatched, reconciled };
}

/** Owner retries a failed run, or re-dispatches the same ticket to the same agent. */
export async function retryRun(db: Db, runId: string) {
  await db
    .update(agentRuns)
    .set({ status: "queued", attempts: 0, lastError: null, nextAttemptAt: new Date(), finishedAt: null, updatedAt: new Date() })
    .where(and(eq(agentRuns.id, runId), inArray(agentRuns.status, ["failed", "cancelled"])));
  return processRun(db, runId);
}

export async function cancelRun(db: Db, runId: string, actorId: string) {
  const [run] = await db.select().from(agentRuns).where(eq(agentRuns.id, runId));
  if (!run) return;
  const [agent] = await db.select().from(actors).where(eq(actors.id, run.agentId));
  await db
    .update(agentRuns)
    .set({ status: "cancelled", finishedAt: new Date(), updatedAt: new Date() })
    .where(eq(agentRuns.id, runId));
  await logActivity(db, { actorId, entityType: "ticket", entityId: run.ticketId, action: "run_cancelled", data: { runId } });
  try {
    if (agent) await adapters[run.adapter]?.cancel?.(run, agent);
  } catch (e) {
    console.error(`[dispatch] cancel ${runId}`, e);
  }
}
