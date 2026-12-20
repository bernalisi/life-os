import { withPrincipal } from "@/lib/api";
import { listMyWork } from "@/modules/tasks/service";

export const GET = withPrincipal(async (_req, { db, p }) => ({
  actor: { handle: p.actor.handle, name: p.actor.name, kind: p.actor.kind },
  scopes: [...p.scopes],
  work: await listMyWork(db, p),
}));
