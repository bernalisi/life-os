// Module boundaries (see AGENTS.md → "Modules").
// A module in src/modules/<m>/ may import core (src/modules/core, src/db, src/lib) but never
// another module, and never a surface (src/app, src/mcp). Surfaces compose modules.
import { readdirSync } from "node:fs";

const MODULES = readdirSync(new URL("./src/modules", import.meta.url), { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name !== "core")
  .map((d) => d.name);

export const moduleBoundaries = MODULES.map((mod) => {
  const others = MODULES.filter((m) => m !== mod);
  return {
    files: [`src/modules/${mod}/**/*.{ts,tsx}`],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            ...others.map((o) => ({
              group: [`@/modules/${o}`, `@/modules/${o}/**`, `../${o}`, `../${o}/**`],
              message: `Module "${mod}" must not import module "${o}". Use core (links, ids) or compose them in a surface (UI/MCP/REST).`,
            })),
            { group: ["@/app/**", "@/mcp/**"], message: "Modules must not import surfaces (app routes, MCP)." },
          ],
        },
      ],
    },
  };
});
