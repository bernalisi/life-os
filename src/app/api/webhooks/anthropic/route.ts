import Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { agentRuns, TERMINAL_RUN_STATUSES } from "@/db/schema";
import { adapters } from "@/dispatch/adapters";
import { actors } from "@/db/schema";
import { reportRun } from "@/modules/tasks/service";

/**
 * Optional: Anthropic -> us notifications for Managed Agents sessions
 * (register in Console -> Manage -> Webhooks, subscribe to session.status_idled and
 * session.status_terminated, put the whsec_ secret in ANTHROPIC_WEBHOOK_SIGNING_KEY).
 * Webhooks are best-effort; the cron sweeper reconciles anything missed.
 */
const client = new Anthropic();

export async function POST(req: Request) {
  const raw = await req.text(); // raw body: re-serialized JSON would break the signature
  let event: { data: { type: string; session_id?: string } };
  try {
    event = (await client.beta.webhooks.unwrap(raw, { headers: Object.fromEntries(req.headers) })) as typeof event;
  } catch {
    return NextResponse.json({ error: "invalid signature" }, { status: 400 });
  }
  const { type, session_id } = event.data;
  if (!session_id || !["session.status_idled", "session.status_terminated"].includes(type)) {
    return new Response(null, { status: 204 });
  }
  const db = await getDb();
  const [row] = await db
    .select({ run: agentRuns, agent: actors })
    .from(agentRuns)
    .innerJoin(actors, eq(actors.id, agentRuns.agentId))
    .where(eq(agentRuns.externalId, session_id))
    .limit(1);
  // Unknown session, or the agent already reported a final status: nothing to do (also dedupes retries).
  if (!row || TERMINAL_RUN_STATUSES.includes(row.run.status) || row.run.status === "needs_input") {
    return new Response(null, { status: 204 });
  }
  const r = await adapters.claude_managed.reconcile?.(row.run, row.agent);
  if (r) await reportRun(db, null, row.run.id, { status: r.status, message: r.message });
  return new Response(null, { status: 204 });
}
