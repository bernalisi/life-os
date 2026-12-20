import Link from "next/link";
import { getDb } from "@/db";
import { requireOwner } from "@/modules/core/session";
import { listNotes } from "@/modules/notes/service";
import { fmtDateTime } from "@/components/badges";
import { createNoteAction } from "../actions";

export default async function NotesPage({ searchParams }: PageProps<"/notes">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const tag = typeof sp.tag === "string" ? sp.tag : undefined;
  const rows = await listNotes(await getDb(), await requireOwner(), { q, tag });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <form action={createNoteAction} className="flex gap-2">
          <input name="title" className="input w-72" placeholder="New note title" />
          <button className="btn">New note</button>
        </form>
        <form className="ml-auto flex gap-2">
          <input name="q" defaultValue={q} className="input w-60" placeholder="Search notes…" />
          <button className="btn-ghost">Search</button>
        </form>
      </div>
      {tag && <p className="text-sm">Tag: <b>#{tag}</b> · <Link href="/notes" className="text-accent">clear</Link></p>}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {rows.length === 0 && <p className="text-sm text-fg-muted">No notes yet.</p>}
        {rows.map((n) => (
          <Link key={n.id} href={`/notes/${n.id}`} className="card block hover:border-border-strong">
            <div className="flex items-center gap-2 font-medium">{n.pinned && "📌"} {n.title}</div>
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-sm text-fg-secondary">{n.body}</p>
            <div className="mt-2 flex flex-wrap gap-1 text-xs text-fg-muted">
              {n.tags.map((t) => <span key={t}>#{t}</span>)}
              <span className="ml-auto">{fmtDateTime(n.updatedAt)}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
