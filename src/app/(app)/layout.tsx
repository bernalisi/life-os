import Link from "next/link";
import { logout } from "../login/actions";

const NAV = [
  { href: "/", label: "Tickets" },
  { href: "/notes", label: "Notes" },
  { href: "/agents", label: "Agents" },
];

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-10 border-b border-zinc-200 bg-white/80 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/80">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-2.5">
          <Link href="/" className="font-semibold tracking-tight">life-os</Link>
          <nav className="flex gap-4 text-sm text-zinc-600 dark:text-zinc-400">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="hover:text-zinc-900 dark:hover:text-zinc-100">
                {n.label}
              </Link>
            ))}
            <span className="cursor-not-allowed text-zinc-400" title="Coming soon">Finance</span>
          </nav>
          <form action={logout} className="ml-auto">
            <button className="text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
