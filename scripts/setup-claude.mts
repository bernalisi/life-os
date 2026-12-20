/**
 * One-time setup of the Claude Managed Agent that life-os pushes work to.
 *
 * Creates (on your Anthropic account):
 *   1. an environment (sandbox config; limited network, MCP servers allowed)
 *   2. a vault holding a life-os API token for the `claude` actor, bound to <APP_URL>/api/mcp
 *   3. an agent (Claude Opus 5.5) connected to the life-os MCP server
 * and prints the ids to put in your env (ANTHROPIC_AGENT_ID, ANTHROPIC_ENVIRONMENT_ID, ANTHROPIC_VAULT_ID).
 *
 * Requires: ANTHROPIC_API_KEY (or `ant auth login`), APP_URL = the public https URL of this app,
 * and the same DATABASE_URL the app uses (to mint the agent's life-os token).
 */
import Anthropic from "@anthropic-ai/sdk";
import { createDb } from "../src/db/client";
import { createApiToken } from "../src/modules/core/tokens";

const appUrl = process.env.APP_URL?.replace(/\/$/, "");
if (!appUrl?.startsWith("https://")) {
  console.error("Set APP_URL to the public https URL of your deployment (Anthropic must reach /api/mcp).");
  process.exit(1);
}
const mcpUrl = `${appUrl}/api/mcp`;
const client = new Anthropic();
const db = await createDb();

const { token } = await createApiToken(db, "act_claude", "claude managed agent", [
  "tasks:read",
  "tasks:write",
  "notes:read",
  "notes:write",
]);

const environment = await client.beta.environments.create({
  name: "life-os",
  config: {
    type: "cloud",
    // Web search/fetch are off and the sandbox reaches only package registries + MCP servers.
    // To let the agent research the web, list hosts in allowed_hosts and enable the web tools below.
    networking: { type: "limited", allow_package_managers: true, allow_mcp_servers: true },
  },
});

const vault = await client.beta.vaults.create({ display_name: "life-os" });
await client.beta.vaults.credentials.create(vault.id, {
  display_name: "life-os MCP token",
  auth: { type: "static_bearer", mcp_server_url: mcpUrl, token },
});

const agent = await client.beta.agents.create({
  name: "life-os assistant",
  model: "claude-opus-5-5",
  system: [
    "You are the owner's personal executive assistant. Work arrives as tickets from life-os, their task system.",
    "Each task can be anything: drafting a contract or proposal, preparing a presentation outline, research, analysis, code.",
    "Work in your sandbox, then deliver through the life-os MCP tools: add_deliverable for outputs, report_run for status.",
    "Write deliverables as finished, ready-to-use documents in the language of the ticket.",
    "Do not send, sign, pay for or publish anything on the owner's behalf; prepare drafts instead.",
  ].join("\n"),
  mcp_servers: [{ type: "url", name: "life-os", url: mcpUrl }],
  tools: [
    {
      type: "agent_toolset_20260401",
      default_config: { enabled: true, permission_policy: { type: "auto" } },
      configs: [
        { name: "web_fetch", enabled: false },
        { name: "web_search", enabled: false },
      ],
    },
    // life-os is our own server and the agent's only way to report: allow its tools without pausing.
    { type: "mcp_toolset", mcp_server_name: "life-os", default_config: { permission_policy: { type: "always_allow" } } },
  ],
});

console.log(`
✓ Claude Managed Agent ready. Add to your environment:

ANTHROPIC_AGENT_ID=${agent.id}
ANTHROPIC_ENVIRONMENT_ID=${environment.id}
ANTHROPIC_VAULT_ID=${vault.id}
`);
process.exit(0);
