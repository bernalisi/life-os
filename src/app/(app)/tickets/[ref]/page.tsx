import { notFound } from "next/navigation";
import { loadTicket, TicketDetail } from "../ticket-detail";

export default async function TicketPage({ params }: PageProps<"/tickets/[ref]">) {
  const { ref } = await params;
  const data = await loadTicket(ref);
  if (!data) notFound();
  return <TicketDetail data={data} variant="page" />;
}
