// Keyboard key hint, modelled on restaurant-os `NavKbd` / `NavKbdPair`.

export function Kbd({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={`inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] border border-border bg-surface-secondary px-1 font-sans text-xs leading-4 font-normal text-fg-secondary ${className}`}
    >
      {children}
    </kbd>
  );
}

export function KbdPair({ keys }: { keys: readonly string[] }) {
  return (
    <span className="flex items-center gap-1" aria-hidden>
      {keys.map((k, i) => <Kbd key={i}>{k}</Kbd>)}
    </span>
  );
}
