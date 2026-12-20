import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db";
import { requireOwner } from "@/modules/core/session";
import { getNote } from "@/modules/notes/service";
import { ticketsByIds } from "@/modules/tasks/service";
import { AppError } from "@/lib/errors";
import { deleteNoteAction, updateNoteAction } from "../../actions";

export default async function NotePage({ params }: PageProps<"/notes/[id]">) {
  const { id } = await params;
  const db = await getDb();
  let r;
  try {
    r = await getNote(db, await requireOwner(), id);
  } catch (e) {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  }
  const { note } = r;
  const linked = await ticketsByIds(db, r.ticketIds);
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="text-sm text-zinc-500"><Link href="/notes" className="hover:underline">Notes</Link> / {note.title}</div>
      <form action={updateNoteAction.bind(null, id)} className="card space-y-3">
        <input name="title" defaultValue={note.title} className="input text-lg font-semibold" />
        <textarea name="body" defaultValue={note.body} rows={20} className="input font-mono text-[13px]" placeholder="Write in markdown…" />
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label className="label">Tags</label>
            <input name="tags" defaultValue={note.tags.join(", ")} className="input" />
          </div>
          <div>
            <label className="label">Link to ticket</label>
            <input name="link_ticket" className="input" placeholder="T-12" />
          </div>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input type="checkbox" name="pinned" defaultChecked={note.pinned} /> Pinned
          </label>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn">Save</button>
          {linked.length > 0 && (
            <span className="text-sm text-zinc-500">
              Linked:{" "}
              {linked.map((t) => (
                <Link key={t.id} href={`/tickets/T-${t.number}`} className="mr-2 text-sky-600 hover:underline">T-{t.number}</Link>
              ))}
            </span>
          )}
        </div>
      </form>
      <form action={deleteNoteAction.bind(null, id)}>
        <button className="text-sm text-red-600 hover:underline">Delete note</button>
      </form>
    </div>
  );
}
