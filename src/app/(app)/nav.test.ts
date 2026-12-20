import { describe, expect, it } from "vitest";
import { filterByLabel as filterPalette } from "@/components/ui/picker-filter";
import { paletteItems, resolveGoKey, currentNavModule } from "./nav";

describe("keyboard navigation", () => {
  it("G + module letter goes to the module from anywhere", () => {
    expect(resolveGoKey("t", "/notes")).toBe("/");
    expect(resolveGoKey("N", "/")).toBe("/notes");
    expect(resolveGoKey("a", "/notes/note_1")).toBe("/agents");
  });

  it("G + number goes to a page of the current module only", () => {
    expect(resolveGoKey("2", "/")).toBe("/?view=board");
    expect(resolveGoKey("1", "/tickets/T-3")).toBe("/");
    expect(resolveGoKey("3", "/")).toBe("/projects");
    expect(resolveGoKey("2", "/projects")).toBe("/?view=board");
    expect(resolveGoKey("2", "/notes")).toBeNull();
    expect(resolveGoKey("9", "/")).toBeNull();
  });

  it("ignores unknown keys and modules marked soon", () => {
    expect(resolveGoKey("x", "/")).toBeNull();
    expect(resolveGoKey("f", "/")).toBeNull();
  });

  it("knows the current module", () => {
    expect(currentNavModule("/tickets/T-1")?.key).toBe("tasks");
    expect(currentNavModule("/projects")?.key).toBe("tasks");
    expect(currentNavModule("/finance")).toBeNull();
  });

  it("palette lists every page with its shortcut", () => {
    const inTasks = paletteItems("/");
    expect(inTasks.map((i) => i.label)).toEqual(["Tasks · List", "Tasks · Board", "Tasks · Projects", "Notes", "Agents & tokens"]);
    expect(inTasks.find((i) => i.label === "Tasks · Board")?.keys).toEqual(["G", "2"]);
    expect(inTasks.find((i) => i.label === "Notes")?.keys).toEqual(["G", "N"]);
    // page numbers only make sense inside their module
    expect(paletteItems("/notes").find((i) => i.label === "Tasks · Board")?.keys).toBeUndefined();
  });

  it("palette filter matches every word, case-insensitive", () => {
    const items = paletteItems("/");
    expect(filterPalette(items, "BOARD").map((i) => i.label)).toEqual(["Tasks · Board"]);
    expect(filterPalette(items, "tasks li").map((i) => i.label)).toEqual(["Tasks · List"]);
    expect(filterPalette(items, "  ")).toHaveLength(5);
    expect(filterPalette(items, "zzz")).toHaveLength(0);
  });
});
