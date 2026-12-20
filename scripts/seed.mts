/**
 * Creates the owner and a few default agents. Safe to re-run.
 *   pnpm db:seed              -> actors only
 *   pnpm db:seed --token      -> also prints a new owner API token (for Claude Code / Claude Desktop / scripts)
 */
import { createDb } from "../src/db/client";
import { actors, SCOPES } from "../src/db/schema";
import { createApiToken } from "../src/modules/core/tokens";
import { OWNER_ID } from "../src/modules/core/constants";

const db = await createDb();

await db
  .insert(actors)
  .values([
    { id: OWNER_ID, kind: "human", handle: "me", name: "Me" },
    {
      id: "act_claude",
      kind: "agent",
      handle: "claude",
      name: "Claude",
      adapter: "claude_managed",
      instructions:
        "You are the owner's executive assistant. Work autonomously, produce finished deliverables (drafts, documents, research, code), and ask only when a decision is genuinely the owner's.",
    },
    {
      id: "act_grok",
      kind: "agent",
      handle: "grok",
      name: "Grok bot",
      adapter: "mcp_inbox",
      instructions: "Pick up work with get_my_work and report with report_run.",
    },
  ])
  .onConflictDoNothing();
console.log("✓ actors: me, claude (Managed Agents push), grok (MCP inbox)");

if (process.argv.includes("--token")) {
  const { token } = await createApiToken(db, OWNER_ID, "owner cli", [...SCOPES]);
  console.log(`\nOwner API token (shown once):\n  ${token}\n`);
}
process.exit(0);
