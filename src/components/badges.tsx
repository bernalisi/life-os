import type { Priority, RunStatus, TicketStatus } from "@/db/schema";

const STATUS_STYLE: Record<TicketStatus, string> = {
  inbox: "bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300",
  todo: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300",
  in_progress: "bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300",
  waiting: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  review: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300",
  done: "bg-zinc-100 text-zinc-500 line-through dark:bg-zinc-800",
  cancelled: "bg-zinc-100 text-zinc-400 line-through dark:bg-zinc-800",
};

export const STATUS_LABEL: Record<TicketStatus, string> = {
  inbox: "Inbox",
  todo: "To do",
  in_progress: "In progress",
  waiting: "Waiting",
  review: "Review",
  done: "Done",
  cancelled: "Cancelled",
};

export function StatusBadge({ status }: { status: TicketStatus }) {
  return <span className={`rounded px-1.5 py-0.5 text-xs font-medium ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

const PRIORITY_STYLE: Record<Priority, string> = {
  urgent: "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300",
  high: "bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300",
  normal: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300",
  low: "bg-zinc-100 text-zinc-400 dark:bg-zinc-800",
};

export const PRIORITY_LABEL: Record<Priority, string> = { urgent: "P1", high: "P2", normal: "P3", low: "P4" };
export const PRIORITY_OPTION: Record<Priority, string> = {
  urgent: "P1 · Urgent",
  high: "P2 · High",
  normal: "P3 · Normal",
  low: "P4 · Low",
};

export function PriorityTag({ priority }: { priority: Priority }) {
  return <span className={`rounded px-1 text-[11px] font-semibold ${PRIORITY_STYLE[priority]}`}>{PRIORITY_LABEL[priority]}</span>;
}

const RUN_STYLE: Record<RunStatus, string> = {
  queued: "text-zinc-500",
  dispatching: "text-zinc-500",
  dispatched: "text-sky-600",
  running: "text-violet-600",
  needs_input: "text-amber-600",
  succeeded: "text-emerald-600",
  failed: "text-red-600",
  cancelled: "text-zinc-400",
};

export function RunStatusTag({ status }: { status: RunStatus }) {
  return <span className={`text-xs font-semibold uppercase ${RUN_STYLE[status]}`}>{status.replace("_", " ")}</span>;
}

export const fmtDate = (d: Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";

export const fmtDateTime = (d: Date | null | undefined) =>
  d ? new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
