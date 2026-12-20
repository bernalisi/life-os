import Anthropic from "@anthropic-ai/sdk";
import type { Adapter } from "./types";

/**
 * Claude Managed Agents: Anthropic hosts the agent loop and a sandbox per session.
 * The agent is created once by `pnpm setup:claude` (it connects back to this app's MCP
 * server through a vault credential), and each run starts one session.
 *
 * config (all optional; fall back to env):
 *   agentId       -> ANTHROPIC_AGENT_ID
 *   environmentId -> ANTHROPIC_ENVIRONMENT_ID
 *   vaultId       -> ANTHROPIC_VAULT_ID
 */
let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

function cfg(config: Record<string, unknown>, key: string, env: string): string {
  const v = (typeof config[key] === "string" && (config[key] as string)) || process.env[env];
  if (!v) throw new Error(`claude_managed: set config.${key} or ${env}`);
  return v;
}

export const sessionUrl = (id: string) =>
  `https://platform.claude.com/workspaces/${process.env.ANTHROPIC_WORKSPACE ?? "default"}/agents/sessions/${id}`;

export const claudeManagedAdapter: Adapter = {
  async dispatch({ run, ticket, agent, brief }) {
    const agentId = cfg(agent.config, "agentId", "ANTHROPIC_AGENT_ID");
    const environmentId = cfg(agent.config, "environmentId", "ANTHROPIC_ENVIRONMENT_ID");
    const vaultId = (agent.config.vaultId as string | undefined) ?? process.env.ANTHROPIC_VAULT_ID;

    const session = await anthropic().beta.sessions.create({
      agent: agentId,
      environment_id: environmentId,
      ...(vaultId ? { vault_ids: [vaultId] } : {}),
      async_tools: { type: "enabled" },
      title: `T-${ticket.number} ${ticket.title} [${run.id}]`.slice(0, 200),
    });

    // A ticket with a definition of done is one checkable deliverable: kick off with an
    // outcome so a grader iterates the agent against it. Otherwise send a plain message.
    const event = ticket.acceptance.trim()
      ? {
          type: "user.define_outcome" as const,
          description: brief,
          rubric: { type: "text" as const, content: ticket.acceptance },
          max_iterations: 3,
        }
      : { type: "user.message" as const, content: [{ type: "text" as const, text: brief }] };

    await anthropic().beta.sessions.events.send(session.id, { events: [event] });
    return { status: "running", externalId: session.id, externalUrl: sessionUrl(session.id) };
  },

  async reconcile(run) {
    if (!run.externalId) return null;
    const session = await anthropic().beta.sessions.retrieve(run.externalId);
    const status = String((session as { status?: unknown }).status ?? "");
    if (status === "terminated") {
      return { status: "failed", message: "Claude session ended without reporting a result." };
    }
    if (status === "idle") {
      return {
        status: "needs_input",
        message: `Claude session is idle without reporting completion. Open it: ${sessionUrl(run.externalId)}`,
      };
    }
    return null; // running / rescheduling: keep waiting
  },

  async cancel(run) {
    if (!run.externalId) return;
    await anthropic().beta.sessions.events.send(run.externalId, { events: [{ type: "user.interrupt" }] });
  },
};
