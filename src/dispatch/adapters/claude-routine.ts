import { appUrl } from "@/lib/env";
import type { Adapter } from "./types";

/**
 * Claude Code routines: each run starts a Claude Code cloud session through a routine's
 * API trigger. Sessions run on Anthropic's infrastructure and count against the owner's
 * claude.ai subscription (Pro/Max/...), not per-token API billing.
 *
 * Set up once at claude.ai/code/routines: create a routine (prompt + a private repo with
 * instructions only, never the owner's data + connectors), add an API trigger and copy
 * its id (`trig_…`) and token (`sk-ant-oat01-…`, shown once).
 *
 * config (all optional; fall back to env):
 *   routineId -> CLAUDE_ROUTINE_ID
 *   tokenEnv  -> name of the env var holding the routine token (default CLAUDE_ROUTINE_TOKEN)
 *
 * Limits of the trigger API (experimental): no idempotency key (a retried fire can start a
 * second session), no read or cancel endpoint (so no reconcile/cancel here), 30 fires per
 * routine and 100 per account per hour.
 */
export const ROUTINES_API = "https://api.anthropic.com/v1/claude_code/routines";
export const ROUTINE_TEXT_LIMIT = 65_536;
const API_VERSION = "2023-06-01";

export interface RoutineSession {
  sessionId: string;
  sessionUrl: string;
}

/** POST /v1/claude_code/routines/{id}/fire. Throws on any failure; never puts the token in the error. */
export async function fireRoutine(opts: { routineId: string; token: string; text?: string }): Promise<RoutineSession> {
  if (!/^trig_[A-Za-z0-9]+$/.test(opts.routineId)) {
    throw new Error(`claude_routine: routine id must look like trig_…, got "${opts.routineId.slice(0, 40)}"`);
  }
  if (opts.text && opts.text.length > ROUTINE_TEXT_LIMIT) {
    throw new Error(`claude_routine: text is ${opts.text.length} characters, the limit is ${ROUTINE_TEXT_LIMIT}`);
  }
  const res = await fetch(`${ROUTINES_API}/${opts.routineId}/fire`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${opts.token}`,
      "anthropic-version": API_VERSION,
      "anthropic-beta": "experimental-cc-routine-2026-04-01",
      "content-type": "application/json",
    },
    body: JSON.stringify(opts.text ? { text: opts.text } : {}),
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json().catch(() => null)) as {
    claude_code_session_id?: unknown;
    claude_code_session_url?: unknown;
    error?: { type?: unknown; message?: unknown };
  } | null;
  if (!res.ok) {
    const detail = [json?.error?.type, json?.error?.message].filter((x) => typeof x === "string").join(": ");
    const retryAfter = res.headers.get("retry-after");
    throw new Error(
      `claude_routine: fire -> HTTP ${res.status}${detail ? ` (${detail})` : ""}${retryAfter ? `, retry after ${retryAfter}s` : ""}`,
    );
  }
  if (typeof json?.claude_code_session_id !== "string") {
    throw new Error("claude_routine: fire succeeded but returned no session id");
  }
  const sessionId = json.claude_code_session_id;
  const sessionUrl =
    typeof json.claude_code_session_url === "string" ? json.claude_code_session_url : `https://claude.ai/code/${sessionId}`;
  return { sessionId, sessionUrl };
}

/** Extra guidance for a routine session, appended to the common brief. */
function routineFooter(runId: string): string {
  return [
    `## Running as a Claude Code routine`,
    `- This session was started by life-os for run \`${runId}\`. If \`report_run\` says the run is already finished, stop: this is a duplicate start.`,
    `- If the life-os MCP server is not available here, report with \`POST ${appUrl()}/api/v1/runs/${runId}/report\` and a JSON body \`{"status": "...", "summary": "..."}\`, putting links to your outputs in the summary.`,
    `- The repository in this session holds instructions only. Never commit the owner's data, ticket content or deliverables to it; attach outputs to the ticket instead.`,
  ].join("\n");
}

/** The text sent with the fire request: the brief plus routine guidance, cut to the API limit. */
export function routineText(brief: string, runId: string, ticketKey: string): string {
  const footer = routineFooter(runId);
  const full = `${brief}\n\n${footer}`;
  if (full.length <= ROUTINE_TEXT_LIMIT) return full;
  const marker = `\n\n…[brief truncated: read the full ticket ${ticketKey} with get_ticket]`;
  const room = ROUTINE_TEXT_LIMIT - footer.length - marker.length - 2;
  return `${brief.slice(0, room)}${marker}\n\n${footer}`;
}

function routineConfig(config: Record<string, unknown>) {
  const routineId = (typeof config.routineId === "string" && config.routineId) || process.env.CLAUDE_ROUTINE_ID;
  if (!routineId) throw new Error("claude_routine: set config.routineId or CLAUDE_ROUTINE_ID");
  const tokenEnv = (typeof config.tokenEnv === "string" && config.tokenEnv) || "CLAUDE_ROUTINE_TOKEN";
  const token = process.env[tokenEnv];
  if (!token) throw new Error(`claude_routine: env ${tokenEnv} is not set`);
  return { routineId, token };
}

export const claudeRoutineAdapter: Adapter = {
  async dispatch({ run, ticket, agent, brief }) {
    const { routineId, token } = routineConfig(agent.config);
    const session = await fireRoutine({ routineId, token, text: routineText(brief, run.id, `T-${ticket.number}`) });
    return { status: "running", externalId: session.sessionId, externalUrl: session.sessionUrl };
  },
};
