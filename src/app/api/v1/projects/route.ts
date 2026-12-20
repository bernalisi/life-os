import { withPrincipal, readJson } from "@/lib/api";
import { createProject, listProjectsWithCounts } from "@/modules/tasks/service";

const shape = (x: { id: string; name: string; description: string }) => ({ id: x.id, name: x.name, description: x.description });

export const GET = withPrincipal(async (_req, { db, p }) => ({
  projects: (await listProjectsWithCounts(db, p)).map((r) => ({ ...shape(r.project), open_tickets: r.openTickets })),
}));

export const POST = withPrincipal(async (req, { db, p }) => {
  const b = await readJson<{ name?: unknown; description?: unknown }>(req);
  const prj = await createProject(db, p, String(b.name ?? ""), typeof b.description === "string" ? b.description : "");
  return Response.json({ project: shape(prj) }, { status: 201 });
});
