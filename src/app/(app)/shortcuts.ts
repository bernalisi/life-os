// Keyboard shortcuts of the web UI, inspired by Linear and Todoist.
// The single list behind the `?` help dialog; handlers live in sidebar.tsx (global),
// tickets/ticket-shortcuts.tsx (tickets) and tickets/new-ticket-dialog.tsx (the C dialog).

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
    title: "New ticket (in the dialog)",
    items: [
      { keys: ["⌥", "P"], label: "Priority, then 1–4" },
      { keys: ["⌥", "A"], label: "Assignee" },
      { keys: ["⌥", "R"], label: "Project (type a new name to create one)" },
      { keys: ["⌥", "T"], label: "Due date: type tom, next… or a date like 5/1" },
      { keys: ["↵"], label: "Create (⌘↵ from the description)" },
      { keys: ["esc"], label: "Close" },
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

/**
 * A typed due date, day first (the owner is in Italy): "2027-01-05", "5/1", "5.1.27", "05/01/2027".
 * A day/month without a year is the next one on or after today. Returns yyyy-mm-dd or null.
 */
export function parseDay(input: string, now: Date): string | null {
  const s = input.trim();
  let y: number, m: number, d: number;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  const dm = /^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2}|\d{4}))?$/.exec(s);
  if (iso) [y, m, d] = [Number(iso[1]), Number(iso[2]), Number(iso[3])];
  else if (dm) {
    [d, m] = [Number(dm[1]), Number(dm[2])];
    if (dm[3]) y = dm[3].length === 2 ? 2000 + Number(dm[3]) : Number(dm[3]);
    else {
      y = now.getFullYear();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      if (new Date(y, m - 1, d) < today) y += 1;
    }
  } else return null;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null; // e.g. 31/2
  return isoDay(date);
}
