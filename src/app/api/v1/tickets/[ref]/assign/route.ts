import { withPrincipal, readJson } from "@/lib/api";
import { assignTicket } from "@/modules/tasks/service";

export const POST = withPrincipal<{ ref: string }>(async (req, { db, p, params }) => {
  const b = await readJson<{ assignee: string | null; instructions?: string }>(req);
  const r = await assignTicket(db, p, params.ref, b.assignee, b.instructions);
  return { assignee: r.assignee?.handle ?? null, run: r.run };
});
