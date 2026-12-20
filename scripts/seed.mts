/**
 * Creates the owner and a few default agents. Safe to re-run.
 *   pnpm db:seed              -> actors only
 *   pnpm db:seed --token      -> also prints a new owner API token (for Claude Code / Claude Desktop / scripts)
 */
import { createDb } from "../src/db/client";

if (process.env.VERCEL && !process.env.DATABASE_URL) {
  console.log("↷ no DATABASE_URL on this build: skipping seed");
  process.exit(0);
}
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
    {
      // No adapter yet: assigning records the assignee but dispatches nothing (Gemini support is not built).
      id: "act_gemini",
      kind: "agent",
      handle: "gemini",
      name: "Gemini",
      adapter: null,
      instructions: "",
    },
  ])
  .onConflictDoNothing();
console.log("✓ actors: me, claude (Managed Agents push), grok (MCP inbox), gemini (not available yet)");

if (process.argv.includes("--token")) {
  const { token } = await createApiToken(db, OWNER_ID, "owner cli", [...SCOPES]);
  console.log(`\nOwner API token (shown once):\n  ${token}\n`);
}
process.exit(0);
