// Keyboard shortcuts of the web UI, inspired by Linear and Todoist.
// The single list behind the `?` help dialog; handlers live in sidebar.tsx (global)
// and tickets/ticket-shortcuts.tsx (tickets).

export type ShortcutGroup = { title: string; items: { keys: string[]; label: string }[] };

export const SHORTCUTS: ShortcutGroup[] = [
  {
    title: "General",
    items: [
      { keys: ["⌘", "K"], label: "Search or go to…" },
      { keys: ["C"], label: "New ticket" },
      { keys: ["?"], label: "Keyboard shortcuts" },
    ],
  },
  {
    title: "Navigation",
    items: [
      { keys: ["G", "T"], label: "Go to Tasks" },
      { keys: ["G", "N"], label: "Go to Notes" },
      { keys: ["G", "A"], label: "Go to Agents & tokens" },
      { keys: ["G", "1–9"], label: "Go to a page of the current module" },
      { keys: ["["], label: "Collapse / expand the sidebar" },
    ],
  },
  {
    title: "Tickets (hovered, selected or open)",
    items: [
      { keys: ["J", "K"], label: "Select next / previous (also ↓ ↑; ← → across board columns in the panel)" },
      { keys: ["↵"], label: "Open ticket (also O)" },
      { keys: ["P"], label: "Set priority, then 1–4" },
      { keys: ["S"], label: "Set status" },
      { keys: ["A"], label: "Assign" },
      { keys: ["T"], label: "Set due date" },
      { keys: ["D"], label: "Delete" },
      { keys: ["esc"], label: "Close ticket / clear selection" },
    ],
  },
];

/** yyyy-mm-dd in local time (what the date inputs and server actions expect). */
export function isoDay(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(d: Date, n: number) {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

/** Quick due dates, Todoist-style. `value` null = remove the due date. */
export function dueOptions(now: Date): { id: string; label: string; value: string | null; day?: string }[] {
  const dow = now.getDay(); // 0 = Sunday
  const saturday = addDays(now, 6 - dow); // on Saturday: today; on Sunday: the coming one
  const monday = addDays(now, ((8 - dow) % 7) || 7);
  const weekday = (d: Date) => d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
  const opt = (id: string, label: string, d: Date) => ({ id, label, value: isoDay(d), day: weekday(d) });
  return [
    opt("today", "Today", now),
    opt("tomorrow", "Tomorrow", addDays(now, 1)),
    opt("weekend", "This weekend", saturday),
    opt("next-week", "Next week", monday),
    { id: "none", label: "No date", value: null },
  ];
}
