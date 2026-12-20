import { notFound } from "next/navigation";
import { isClaudeActor } from "@/components/actor-icon";
import { loadTicket, TicketDetail } from "../ticket-detail";
import { TicketShortcuts } from "../ticket-shortcuts";
import { isoDay } from "../../shortcuts";

export default async function TicketPage({ params }: PageProps<"/tickets/[ref]">) {
  const { ref } = await params;
  const data = await loadTicket(ref);
  if (!data) notFound();
  const { ticket, key, assignee } = data.d;
  return (
    <>
      <TicketDetail data={data} variant="page" />
      <TicketShortcuts
        tickets={{
          [key]: {
            title: ticket.title,
            priority: ticket.priority,
            status: ticket.status,
            assignee: assignee?.handle ?? null,
            due: ticket.dueAt ? isoDay(new Date(ticket.dueAt)) : null,
          },
        }}
        people={data.people.map((a) => ({ handle: a.handle, name: a.name, agent: a.kind === "agent", claude: isClaudeActor(a) }))}
        openRef={key}
        afterDeleteHref="/"
      />
    </>
  );
}
