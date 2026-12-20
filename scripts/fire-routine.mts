/**
 * Fires the Claude Code routine once, to check the routine id and token before assigning tickets.
 *   CLAUDE_ROUTINE_ID=trig_… CLAUDE_ROUTINE_TOKEN=sk-ant-oat01-… pnpm routine:fire ["message"]
 * Starts a real cloud session (counts against your claude.ai plan) and prints its URL.
 */
import { fireRoutine } from "../src/dispatch/adapters/claude-routine";

const routineId = process.env.CLAUDE_ROUTINE_ID;
const token = process.env.CLAUDE_ROUTINE_TOKEN;
if (!routineId || !token) {
  console.error("Set CLAUDE_ROUTINE_ID and CLAUDE_ROUTINE_TOKEN (from claude.ai/code/routines → API trigger).");
  process.exit(1);
}
const text =
  process.argv.slice(2).join(" ") ||
  "Connectivity test from life-os. There is no task: reply with one line confirming you started, then stop.";

try {
  const s = await fireRoutine({ routineId, token, text });
  console.log(`✓ session started: ${s.sessionUrl}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
}
