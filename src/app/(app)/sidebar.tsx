"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { MODULE_NAV, SIDEBAR_COOKIE, SYSTEM_NAV, type NavModule, type NavPage } from "./nav";

function moduleActive(m: NavModule, pathname: string) {
  return m.paths.some((p) => (p === "/" ? pathname === "/" : pathname === p || pathname.startsWith(`${p}/`)));
}

function pageActive(page: NavPage, pathname: string, sp: URLSearchParams) {
  const [path] = page.href.split("?");
  if (path !== pathname) return false;
  // a page without `match` is the default view: active only when no sibling's match applies
  if (page.match) return Object.entries(page.match).every(([k, v]) => sp.get(k) === v);
  return true;
}

function ModuleItem({ m, pathname, sp, onNavigate }: { m: NavModule; pathname: string; sp: URLSearchParams; onNavigate: () => void }) {
  const active = moduleActive(m, pathname);
  if (m.soon) {
    return (
      <li>
        <span className="flex cursor-not-allowed items-center justify-between rounded-md px-2.5 py-1.5 text-base text-fg-disabled" title="Coming soon">
          {m.label}
          <span className="rounded border border-border px-1 text-2xs">Soon</span>
        </span>
      </li>
    );
  }
  const activePage = m.pages?.find((p) => p.match && pageActive(p, pathname, sp)) ?? m.pages?.find((p) => !p.match && pageActive(p, pathname, sp));
  return (
    <li>
      <Link
        href={m.href}
        onClick={onNavigate}
        className={`flex items-center rounded-md px-2.5 py-1.5 text-base ${
          active ? "font-semibold text-accent" : "text-fg-secondary hover:bg-surface-hover hover:text-fg"
        } ${active && !m.pages ? "bg-surface-selected" : ""}`}
      >
        {m.label}
      </Link>
      {active && m.pages && (
        <ul className="mt-0.5 space-y-0.5">
          {m.pages.map((p) => {
            const on = p === activePage;
            return (
              <li key={p.href}>
                <Link
                  href={p.href}
                  onClick={onNavigate}
                  className={`block rounded-md py-1.5 pl-7 pr-2.5 text-base ${
                    on ? "bg-surface-selected font-medium text-fg" : "text-fg-secondary hover:bg-surface-hover hover:text-fg"
                  }`}
                >
                  {p.label}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

function isTyping(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function Sidebar({ signOut, initialCollapsed }: { signOut: React.ReactNode; initialCollapsed: boolean }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const close = () => setOpen(false);

  const toggleCollapsed = () =>
    setCollapsed((c) => {
      document.cookie = `${SIDEBAR_COOKIE}=${c ? "expanded" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
      return !c;
    });

  // "[" toggles the sidebar (desktop: collapse/expand, phone: the drawer), unless typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "[" || e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      e.preventDefault();
      if (window.matchMedia("(min-width: 48rem)").matches) toggleCollapsed();
      else setOpen((o) => !o);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const nav = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-4 py-3.5">
        <span className="flex size-6 items-center justify-center rounded-md bg-solid text-xs font-semibold text-solid-fg">L</span>
        <Link href="/" onClick={close} className="text-md font-semibold tracking-tight text-fg">life-os</Link>
        <button
          type="button"
          onClick={toggleCollapsed}
          className="ml-auto hidden rounded-md px-1.5 py-0.5 text-sm text-fg-muted hover:bg-surface-hover hover:text-fg md:block"
          aria-label="Collapse sidebar"
          title="Collapse sidebar ( [ )"
        >
          «
        </button>
      </div>
      <nav className="flex-1 overflow-y-auto px-2 pb-4">
        <p className="label px-2.5 pt-2">Modules</p>
        <ul className="space-y-0.5">
          {MODULE_NAV.map((m) => <ModuleItem key={m.key} m={m} pathname={pathname} sp={sp} onNavigate={close} />)}
        </ul>
        <p className="label mt-5 px-2.5">System</p>
        <ul className="space-y-0.5">
          {SYSTEM_NAV.map((m) => <ModuleItem key={m.key} m={m} pathname={pathname} sp={sp} onNavigate={close} />)}
        </ul>
      </nav>
      <div className="border-t border-border px-2 py-2">{signOut}</div>
    </div>
  );

  return (
    <>
      {/* phone: top bar + drawer */}
      <div className="sticky top-0 z-10 flex items-center gap-3 border-b border-border bg-surface px-4 py-2.5 md:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-md border border-border px-2 py-1 text-sm text-fg-secondary hover:bg-surface-hover"
          aria-label="Open menu"
        >
          Menu
        </button>
        <Link href="/" className="font-semibold tracking-tight">life-os</Link>
      </div>
      {open && (
        <div className="fixed inset-0 z-overlay md:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-scrim" onClick={close} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-border bg-surface-secondary shadow-elevation-3">{nav}</aside>
        </div>
      )}
      {/* desktop: fixed sidebar, collapsible with "[" */}
      {collapsed ? (
        <div className="sticky top-0 hidden h-screen shrink-0 border-r border-border bg-surface-secondary px-1.5 py-3 md:block">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="rounded-md px-1.5 py-0.5 text-sm text-fg-muted hover:bg-surface-hover hover:text-fg"
            aria-label="Expand sidebar"
            title="Expand sidebar ( [ )"
          >
            »
          </button>
        </div>
      ) : (
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-surface-secondary md:block">{nav}</aside>
      )}
    </>
  );
}
