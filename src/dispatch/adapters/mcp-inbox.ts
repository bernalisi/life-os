import type { Adapter } from "./types";

/**
 * Pull-style agents (e.g. a Grok bot or any MCP client you run yourself) that have no
 * endpoint to push to. The run is marked as dispatched and waits in the agent's inbox;
 * the agent finds it with the `get_my_work` MCP tool.
 * If the agent has `config.notifyUrl`, it is pinged (no payload beyond ids) so it can wake up.
 */
export const mcpInboxAdapter: Adapter = {
  async dispatch({ run, ticket, agent }) {
    const notifyUrl = typeof agent.config.notifyUrl === "string" ? agent.config.notifyUrl : null;
    if (notifyUrl) {
      const res = await fetch(notifyUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ event: "run.available", run_id: run.id, ticket: `T-${ticket.number}` }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`notify ${notifyUrl} -> HTTP ${res.status}`);
    }
    return { status: "dispatched" };
  },
};
