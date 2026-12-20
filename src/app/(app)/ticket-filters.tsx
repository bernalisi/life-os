"use client";

import { useRouter } from "next/navigation";
import { ActorIcon, isAvailableProvider, UNAVAILABLE_LABEL, type Provider } from "@/components/actor-icon";
import { FilterPopover, type FilterSection } from "@/components/ui/filter-popover";

type Person = { handle: string; name: string; agent: boolean; provider: Provider | null };

/** The Tasks list's filter popover: projects, assignees and closed tickets, kept in the URL. */
export function TicketFilters({
  projects,
  people,
  project,
  assignee,
  closed,
  keep,
}: {
  projects: string[];
  people: Person[];
  project: string[];
  assignee: string[];
  closed: boolean;
  /** Other query params to carry over (view, q). */
  keep: Record<string, string | undefined>;
}) {
  const router = useRouter();
  const sections: FilterSection[] = [
    { id: "project", title: "Project", options: projects.map((name) => ({ value: name, label: name })) },
    {
      id: "assignee",
      title: "Assignee",
      options: people.map((a) => ({
        value: a.handle,
        label: a.name,
        detail: isAvailableProvider(a.provider) ? `@${a.handle}` : `@${a.handle} · ${UNAVAILABLE_LABEL}`,
        icon: <ActorIcon actor={{ kind: a.agent ? "agent" : "human", handle: a.handle }} provider={a.provider} />,
      })),
    },
    { id: "status", title: "Status", options: [{ value: "closed", label: "Include closed", detail: "Done, cancelled" }] },
  ];

  return (
    <FilterPopover
      sections={sections}
      value={{ project, assignee, status: closed ? ["closed"] : [] }}
      searchPlaceholder="e.g. Work, claude…"
      onApply={(v) => {
        const u = new URLSearchParams();
        for (const [k, x] of Object.entries(keep)) if (x) u.set(k, x);
        for (const x of v.project ?? []) u.append("project", x);
        for (const x of v.assignee ?? []) u.append("assignee", x);
        if (v.status?.includes("closed")) u.set("closed", "1");
        router.push(`/?${u}`, { scroll: false });
      }}
    />
  );
}
