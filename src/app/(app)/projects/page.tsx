import Link from "next/link";
import { getDb } from "@/db";
import { requireOwner } from "@/modules/core/session";
import { listProjectsWithCounts } from "@/modules/tasks/service";
import { ProjectForm } from "./project-form";

export default async function ProjectsPage() {
  const rows = await listProjectsWithCounts(await getDb(), await requireOwner());
  return (
    <div className="space-y-4">
      <ProjectForm />
      {rows.length === 0 ? (
        <p className="text-sm text-fg-muted">No projects yet.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {rows.map(({ project, openTickets }) => (
            <Link
              key={project.id}
              href={`/?${new URLSearchParams({ project: project.name })}`}
              className="card block hover:border-border-strong"
            >
              <div className="flex items-center gap-2 font-medium">
                <span className="truncate">{project.name}</span>
                <span className="ml-auto shrink-0 text-xs font-normal text-fg-muted">
                  {openTickets} open {openTickets === 1 ? "ticket" : "tickets"}
                </span>
              </div>
              {project.description && <p className="mt-1 line-clamp-2 text-sm text-fg-secondary">{project.description}</p>}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
