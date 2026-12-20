import type { Actor, AgentRun, Ticket } from "@/db/schema";
import { appUrl } from "@/lib/env";

/** The task brief every agent receives, whatever the provider. */
export function buildBrief(run: AgentRun, ticket: Ticket, agent: Actor): string {
  const key = `T-${ticket.number}`;
  const parts = [
    `# Task ${key}: ${ticket.title}`,
    `Run id: \`${run.id}\` · Priority: ${ticket.priority}${ticket.dueAt ? ` · Due: ${ticket.dueAt.toISOString().slice(0, 10)}` : ""}`,
  ];
  if (agent.instructions.trim()) parts.push(`## Standing instructions\n${agent.instructions.trim()}`);
  if (ticket.description.trim()) parts.push(`## Description\n${ticket.description.trim()}`);
  if (ticket.acceptance.trim()) parts.push(`## Definition of done\n${ticket.acceptance.trim()}`);
  if (run.instructions.trim()) parts.push(`## Instructions for this run\n${run.instructions.trim()}`);
  parts.push(
    [
      `## How to report back`,
      `You have the **life-os** MCP server (${appUrl()}/api/mcp). Use it, not chat, to report:`,
      `1. \`report_run\` with run_id \`${run.id}\` and status \`running\` when you start.`,
      `2. \`add_deliverable\` for every output (inline markdown, or a URL to a doc/file/PR/draft).`,
      `3. If you are blocked or need a decision, \`report_run\` with status \`needs_input\` and a clear question, then stop.`,
      `4. When finished, \`report_run\` with status \`succeeded\` and a short summary (or \`failed\` with the reason).`,
      `Never send emails, sign, pay, or publish anything on the owner's behalf unless this task explicitly says so: prepare drafts and report them as deliverables instead.`,
    ].join("\n"),
  );
  return parts.join("\n\n");
}
