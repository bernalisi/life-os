# life-os: notes for coding agents

- Read `docs/ARCHITECTURE.md` first.
- Business rules live in `src/modules/*/service.ts`; UI (server actions), REST (`src/app/api/v1`) and MCP (`src/mcp/server.ts`) are thin wrappers. Add features in the service, then expose them.
- Schema changes: edit `src/db/schema.ts`, run `pnpm db:generate`, commit the generated SQL in `drizzle/`.
- New push target: implement `Adapter` in `src/dispatch/adapters/`, register it in `adapters/index.ts` and `ADAPTERS` in the schema.
- Before committing: `pnpm typecheck && pnpm lint && pnpm build`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
