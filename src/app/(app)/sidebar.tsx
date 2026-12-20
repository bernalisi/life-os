"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Kbd, KbdPair } from "@/components/ui/kbd";
import { CommandPalette, SearchIcon } from "./command-palette";
import { ShortcutsHelp } from "./shortcuts-help";
import { NewTicketDialog } from "./tickets/new-ticket-dialog";
import { GO_SEQUENCE_MS, MODULE_NAV, SIDEBAR_COOKIE, SYSTEM_NAV, isTypingTarget, moduleActive, resolveGoKey, type NavModule, type NavPage } from "./nav";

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
        <span className="flex-1">{m.label}</span>
        {m.letter && <Shortcut keys={["G", m.letter]} />}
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
                  className={`flex items-center rounded-md py-1.5 pl-7 pr-2.5 text-base ${
                    on ? "bg-surface-selected font-medium text-fg" : "text-fg-secondary hover:bg-surface-hover hover:text-fg"
                  }`}
                >
                  <span className="flex-1">{p.label}</span>
                  {p.shortcut && <Shortcut keys={["G", String(p.shortcut)]} />}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

/** Key hint on a nav row; keyboard shortcuts are desktop-only. */
function Shortcut({ keys }: { keys: string[] }) {
  return (
    <span className="hidden md:contents">
      <KbdPair keys={keys} />
    </span>
  );
}

/**
 * Global shortcuts: ⌘K / Ctrl+K toggles the palette, `G` then a letter/number navigates,
 * `C` opens the New ticket dialog, `?` lists the shortcuts, `[` collapses the sidebar. Listens in the capture phase so it runs before
 * page-level handlers (ticket shortcuts), and marks the keys it consumes with preventDefault.
 */
function useNavShortcuts(
  pathname: string,
  setPalette: (fn: (open: boolean) => boolean) => void,
  toggleHelp: () => void,
  toggleSidebar: () => void,
  newTicket: () => void,
) {
  const router = useRouter();
  const pathRef = useRef(pathname);
  useEffect(() => {
    pathRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let armedUntil = 0;
    function onKey(e: KeyboardEvent) {
      if (e.repeat || e.isComposing) return;
      if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((open) => !open);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (document.querySelector('[aria-modal="true"]')) return; // a menu or dialog is open
      if (Date.now() < armedUntil) {
        if (e.key === "Shift") return; // a bare modifier must not disarm the sequence
        armedUntil = 0;
        e.preventDefault(); // the key after G is never a shortcut of its own
        const href = resolveGoKey(e.key, pathRef.current);
        if (href) router.push(href);
        return;
      }
      if (e.shiftKey && e.key === "?") {
        e.preventDefault();
        toggleHelp();
        return;
      }
      if (e.key === "[") {
        e.preventDefault();
        toggleSidebar();
        return;
      }
      if (e.shiftKey) return;
      const key = e.key.toLowerCase();
      if (key === "g") {
        e.preventDefault();
        armedUntil = Date.now() + GO_SEQUENCE_MS;
      } else if (key === "c") {
        e.preventDefault();
        newTicket();
      }
    }
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [router, setPalette, toggleHelp, toggleSidebar, newTicket]);
}

function PlusIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className={className} aria-hidden>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function SearchButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Search or go to…"
      aria-keyshortcuts="Meta+K Control+K"
      className="flex h-8 w-full items-center gap-2 rounded-[5px] border border-border bg-surface px-2 text-left hover:bg-surface-hover"
    >
      <SearchIcon className="size-4 shrink-0 text-fg-muted" />
      <span className="min-w-0 flex-1 truncate text-base leading-5 text-fg-placeholder">Search or go to…</span>
      <span className="hidden md:contents">
        <Kbd>⌘K</Kbd>
      </span>
    </button>
  );
}

export function Sidebar({ signOut, initialCollapsed }: { signOut: React.ReactNode; initialCollapsed: boolean }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [creating, setCreating] = useState(false);
  const newTicket = useCallback(() => {
    setOpen(false);
    setCreating(true);
  }, []);
  // the dialog prefills the project the Tasks list is filtered on (when it is just one)
  const filtered = pathname === "/" ? sp.getAll("project") : [];
  const defaultProject = filtered.length === 1 ? filtered[0] : null;
  const close = () => setOpen(false);
  const toggleHelp = useCallback(() => setHelp((h) => !h), []);

  const toggleCollapsed = useCallback(
    () =>
      setCollapsed((c) => {
        document.cookie = `${SIDEBAR_COOKIE}=${c ? "expanded" : "collapsed"}; path=/; max-age=31536000; samesite=lax`;
        return !c;
      }),
    [],
  );
  // "[" toggles the sidebar: desktop collapses/expands it, phone opens/closes the drawer.
  const toggleSidebar = useCallback(() => {
    if (window.matchMedia("(min-width: 48rem)").matches) toggleCollapsed();
    else setOpen((o) => !o);
  }, [toggleCollapsed]);
  useNavShortcuts(pathname, setPalette, toggleHelp, toggleSidebar, newTicket);
  const openPalette = () => {
    setOpen(false);
    setPalette(true);
  };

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
      <div className="flex gap-1 px-2 pb-2">
        <SearchButton onOpen={openPalette} />
        <button
          type="button"
          onClick={newTicket}
          aria-label="New ticket"
          aria-keyshortcuts="C"
          title="New ticket (C)"
          className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border border-border bg-surface text-fg-muted hover:bg-surface-hover hover:text-fg"
        >
          <PlusIcon className="size-4" />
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
      <div className="border-t border-border px-2 py-2">
        <button
          type="button"
          onClick={() => {
            close();
            setHelp(true);
          }}
          className="hidden w-full items-center rounded-md px-2.5 py-1.5 text-left text-base text-fg-muted hover:bg-surface-hover hover:text-fg md:flex"
        >
          <span className="flex-1">Keyboard shortcuts</span>
          <Kbd>?</Kbd>
        </button>
        {signOut}
      </div>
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
        <Link href="/" className="flex-1 font-semibold tracking-tight">life-os</Link>
        <button
          type="button"
          onClick={openPalette}
          aria-label="Search or go to…"
          className="flex size-8 items-center justify-center rounded-md border border-border text-fg-muted hover:bg-surface-hover"
        >
          <SearchIcon className="size-4" />
        </button>
        <button
          type="button"
          onClick={newTicket}
          aria-label="New ticket"
          className="flex size-8 items-center justify-center rounded-md border border-border text-fg-muted hover:bg-surface-hover"
        >
          <PlusIcon className="size-4" />
        </button>
      </div>
      <NewTicketDialog open={creating} onClose={() => setCreating(false)} defaultProject={defaultProject} />
      {palette && <CommandPalette pathname={pathname} onClose={() => setPalette(false)} />}
      {help && <ShortcutsHelp onClose={() => setHelp(false)} />}
      {open && (
        <div className="fixed inset-0 z-overlay md:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-scrim" onClick={close} />
          <aside className="absolute inset-y-0 left-0 w-64 border-r border-border bg-surface-secondary shadow-elevation-3">{nav}</aside>
        </div>
      )}
      {/* desktop: fixed sidebar, collapsible with "[" */}
      {collapsed ? (
        <div className="sticky top-0 hidden h-screen shrink-0 flex-col items-center gap-1 border-r border-border bg-surface-secondary px-1.5 py-3 md:flex">
          <button
            type="button"
            onClick={toggleCollapsed}
            className="rounded-md px-1.5 py-0.5 text-sm text-fg-muted hover:bg-surface-hover hover:text-fg"
            aria-label="Expand sidebar"
            title="Expand sidebar ( [ )"
          >
            »
          </button>
          <button
            type="button"
            onClick={openPalette}
            className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover hover:text-fg"
            aria-label="Search or go to…"
            title="Search or go to… (⌘K)"
          >
            <SearchIcon className="size-4" />
          </button>
          <button
            type="button"
            onClick={newTicket}
            className="flex size-7 items-center justify-center rounded-md text-fg-muted hover:bg-surface-hover hover:text-fg"
            aria-label="New ticket"
            title="New ticket (C)"
          >
            <PlusIcon className="size-4" />
          </button>
        </div>
      ) : (
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 border-r border-border bg-surface-secondary md:block">{nav}</aside>
      )}
    </>
  );
}
