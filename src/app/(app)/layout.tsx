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
      <header className="sticky top-0 z-10 border-b border-border bg-surface/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-2.5">
          <Link href="/" className="font-semibold tracking-tight">life-os</Link>
          <nav className="flex gap-4 text-sm text-fg-secondary">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="hover:text-fg">
                {n.label}
              </Link>
            ))}
            <span className="cursor-not-allowed text-fg-disabled" title="Coming soon">Finance</span>
          </nav>
          <form action={logout} className="ml-auto">
            <button className="text-sm text-fg-muted hover:text-fg">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-4 py-6">{children}</main>
    </div>
  );
}
