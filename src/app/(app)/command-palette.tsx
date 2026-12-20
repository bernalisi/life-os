"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Picker } from "@/components/ui/picker";
import { paletteItems } from "./nav";

export { SearchIcon } from "@/components/ui/picker";

/** "Search or go to…" palette (⌘K), modelled on restaurant-os `NavPalette`. Mount only while open. */
export function CommandPalette({ pathname, onClose }: { pathname: string; onClose: () => void }) {
  const router = useRouter();
  const items = useMemo(() => paletteItems(pathname), [pathname]);
  return (
    <Picker
      label="Search or go to…"
      heading="Go to"
      items={items}
      onClose={onClose}
      onSelect={(item) => {
        const target = items.find((i) => i.id === item.id);
        if (target) router.push(target.href);
      }}
    />
  );
}
