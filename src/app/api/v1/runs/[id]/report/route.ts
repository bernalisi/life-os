import { withPrincipal, readJson } from "@/lib/api";
import { reportRun } from "@/modules/tasks/service";
import { AppError } from "@/lib/errors";

const ALLOWED = ["running", "needs_input", "succeeded", "failed"] as const;

/** REST equivalent of the `report_run` MCP tool, for webhook-driven agents. */
export const POST = withPrincipal<{ id: string }>(async (req, { db, p, params }) => {
  const b = await readJson<{ status: (typeof ALLOWED)[number]; summary?: string; message?: string }>(req);
  if (!ALLOWED.includes(b.status)) throw new AppError(`status must be one of ${ALLOWED.join(", ")}`);
  return reportRun(db, p, params.id, b);
});
