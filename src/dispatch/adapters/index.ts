import type { AdapterType } from "@/db/schema";
import type { Adapter } from "./types";
import { claudeManagedAdapter } from "./claude-managed";
import { claudeRoutineAdapter } from "./claude-routine";
import { webhookAdapter } from "./webhook";
import { mcpInboxAdapter } from "./mcp-inbox";

export const adapters: Record<AdapterType, Adapter> = {
  claude_managed: claudeManagedAdapter,
  claude_routine: claudeRoutineAdapter,
  webhook: webhookAdapter,
  mcp_inbox: mcpInboxAdapter,
};

export const ADAPTER_LABELS: Record<AdapterType, string> = {
  claude_managed: "Claude (Managed Agents, push)",
  claude_routine: "Claude Code routine (push, uses your claude.ai plan)",
  webhook: "Webhook (push to any endpoint)",
  mcp_inbox: "MCP inbox (agent pulls via MCP)",
};
