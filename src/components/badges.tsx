import type { Priority, RunStatus, TicketStatus } from "@/db/schema";

const STATUS_STYLE: Record<TicketStatus, string> = {
  inbox: "bg-surface-tertiary text-fg-secondary",
  todo: "bg-info-surface text-info",
  in_progress: "bg-track-24-surface text-track-24-fg",
  waiting: "bg-warning-surface text-warning",
  review: "bg-success-surface text-success",
  done: "bg-surface-tertiary text-fg-muted line-through",
  cancelled: "bg-surface-tertiary text-fg-disabled line-through",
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
  urgent: "bg-danger-surface text-danger",
  high: "bg-warning-surface text-warning",
  normal: "bg-surface-tertiary text-fg-secondary",
  low: "bg-surface-tertiary text-fg-muted",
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
  queued: "text-fg-muted",
  dispatching: "text-fg-muted",
  dispatched: "text-info",
  running: "text-track-24-fg",
  needs_input: "text-warning",
  succeeded: "text-success",
  failed: "text-danger",
  cancelled: "text-fg-disabled",
};

export function RunStatusTag({ status }: { status: RunStatus }) {
  return <span className={`text-xs font-semibold uppercase ${RUN_STYLE[status]}`}>{status.replace("_", " ")}</span>;
}

export const fmtDate = (d: Date | null | undefined) =>
  d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";

export const fmtDateTime = (d: Date | null | undefined) =>
  d ? new Date(d).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
