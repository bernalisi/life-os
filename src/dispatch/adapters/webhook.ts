import { createHmac } from "node:crypto";
import { appUrl } from "@/lib/env";
import type { Adapter } from "./types";

/**
 * Generic push: POST the task to any HTTPS endpoint (your Grok bot, an n8n/Zapier flow,
 * a Cloud Run job, an OpenAI/Gemini agent you host...). The receiver reports back via
 * MCP or the REST API using its own life-os token.
 *
 * config: { url: string, secretEnv?: string }  (secretEnv = name of the env var holding the HMAC secret)
 * Signature header: x-life-os-signature: sha256=<hex hmac of `${timestamp}.${body}`>
 */
export const webhookAdapter: Adapter = {
  async dispatch({ run, ticket, agent, brief }) {
    const url = agent.config.url;
    if (typeof url !== "string" || !(url.startsWith("https://") || url.startsWith("http://localhost"))) {
      throw new Error(`agent ${agent.handle}: config.url must be an https URL`);
    }
    const body = JSON.stringify({
      event: "run.dispatched",
      run_id: run.id,
      idempotency_key: run.id,
      ticket: {
        id: ticket.id,
        key: `T-${ticket.number}`,
        title: ticket.title,
        description: ticket.description,
        acceptance: ticket.acceptance,
        priority: ticket.priority,
        due_at: ticket.dueAt,
        labels: ticket.labels,
      },
      instructions: run.instructions,
      brief,
      callbacks: {
        mcp_url: `${appUrl()}/api/mcp`,
        report_url: `${appUrl()}/api/v1/runs/${run.id}/report`,
      },
    });
    const ts = Math.floor(Date.now() / 1000).toString();
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-life-os-timestamp": ts,
      "x-life-os-run": run.id,
    };
    const secretEnv = typeof agent.config.secretEnv === "string" ? agent.config.secretEnv : null;
    const secret = secretEnv ? process.env[secretEnv] : undefined;
    if (secretEnv && !secret) throw new Error(`env ${secretEnv} is not set`);
    if (secret) {
      headers["x-life-os-signature"] = `sha256=${createHmac("sha256", secret).update(`${ts}.${body}`).digest("hex")}`;
    }
    const res = await fetch(url, { method: "POST", headers, body, signal: AbortSignal.timeout(15_000) });
    if (!res.ok) throw new Error(`webhook ${url} -> HTTP ${res.status}`);
    let externalId: string | undefined;
    try {
      const json = (await res.json()) as { id?: unknown };
      if (typeof json?.id === "string") externalId = json.id;
    } catch {
      /* empty or non-JSON body is fine */
    }
    return { status: "dispatched", externalId };
  },
};
