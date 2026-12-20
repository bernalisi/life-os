import { withPrincipal, readJson } from "@/lib/api";
import { addComment } from "@/modules/tasks/service";

export const POST = withPrincipal<{ ref: string }>(async (req, { db, p, params }) => {
  const b = await readJson<{ body: string }>(req);
  return Response.json(await addComment(db, p, params.ref, b.body), { status: 201 });
});
