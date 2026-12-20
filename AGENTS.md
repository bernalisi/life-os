<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# life-os contributor guide

This file is the **single source of rules** for every agent working on this repo
(Claude Code, Codex, Cursor, Gemini CLI, cloud agents). Do not create a second policy file;
`CLAUDE.md` only points here. Keep the Next.js auto-block above intact: `next dev` re-adds it.

life-os is Bernardo's personal operating system: **tickets** for any task in life and work,
**push dispatch** of tickets to AI agents, **notes**, and later **calendar** and **personal finance**.
It has one human user (the owner, `@me`) and many agent users, each with its own scoped API token.
The same rules apply whether an action comes from the web UI, MCP or the REST API.

Read these before changing behaviour, and prefer them over guessing:
`README.md` (what exists today), `docs/ARCHITECTURE.md` (design and the reasons for it).

## 0. Product vision (read first)

Every change must fit these principles. If a task conflicts with them, stop and ask Bernardo.

1. **A personal OS for one person first.** life-os is built for Bernardo, a busy entrepreneur, to run
   all of his life and work: contracts, people, presentations, products, monitoring, money. Prefer
   simple, direct solutions over multi-user/enterprise machinery (no teams, roles or tenants) until
   Bernardo asks for them.
2. **Humans and agents are interchangeable users.** Bernardo and his AI agents (Claude, Gemini,
   Codex, Grok bot, …) use the same system through the same operations. **MCP is a first-class
   interface, not an add-on**: anything the owner can do in the UI, an agent can do through MCP
   (and REST) within its token's scopes, and vice versa. The service layer is the product; UI, MCP and
   REST are thin doors into it.
3. **Modular and compartmentalised.** life-os grows by modules (tasks, notes, calendar, finance, …).
   Each module is a self-contained unit with its own code, tables, scopes and surfaces, isolated from
   the others. **Removability test:** deleting a module must not break the core or any other module;
   it should mean removing its folder, its MCP tools, its pages/routes, its section of the schema
   (plus a migration that drops its tables) and its nav entry, nothing else. Modules relate only
   through core (`links`, actors, activity), never by importing each other.
4. **Push, not poll.** Work assigned to an agent is pushed to it deterministically, with retries.
5. **The owner stays in control.** Agents prepare; Bernardo decides. Agents never send, sign, pay or
   publish on his behalf by default, and only he closes tickets.
6. **Private by default.** His data never leaves his database: not in git, logs, briefs or PRs.

## 1. Keep the docs true (every change)

Other agents start from the docs, so stale docs cause wrong work. In the **same commit/PR** as the change:

- **`README.md` → "Status"**: update when you add, change or remove a feature, a command, an env var
  or a surface (UI page, MCP tool, REST route). Update its "Last updated" date. Keep it a summary:
  a few lines per area, not a changelog.
- **`docs/ARCHITECTURE.md`**: update when you change the data model, a module, the dispatch flow,
  auth/scopes, an adapter, or hosting.
- **`AGENTS.md`**: update when a rule here no longer matches the code. Changing a rule needs Bernardo's OK.
- **`.env.example`**: every new env var, with a comment.

A change that alters behaviour without these updates is not done.

## 2. Workflow

### One branch: `main`

life-os has a single user (Bernardo), so the workflow is deliberately simple.

- **`main` is the only long-lived branch** and it is production (Vercel deploys it).
  There is no `development` branch. Do not create long-lived branches.
- Commit small, focused changes **directly to `main`** when Bernardo asks for them in the session.
  One change per commit, clear message; no drive-by refactors, lockfile churn or dependency bumps.
- **Parallel or background agents always use a short-lived branch** (`claude/<topic>`,
  `codex/<topic>`) and open a PR into `main`; so does any large or risky change. Only the live session
  Bernardo is talking to may push to `main`. Bernardo merges PRs; delete the branch after merge.
- **Before pushing to `main`**: `pnpm typecheck`, `pnpm lint`, `pnpm test` (and `pnpm build` for
  config or dependency changes) pass locally. CI re-runs them on every push.
- **Ask Bernardo first** before changing: auth/session, tokens & scopes, the MCP route, dispatch
  adapters, migrations, `AGENTS.md`, `.env.example`, `next.config.ts`, `vercel.json`, `.github/`.
- Never force-push `main` or rewrite its history.

### Report back

When finished or blocked, tell Bernardo: what changed, commits/branch, commands run and results,
what is still missing, risks and follow-ups.

### Agents working *inside* life-os (as users, not as coders)

Agents that receive tickets through MCP/webhooks follow the brief in `src/dispatch/brief.ts`:
report with `report_run`, attach outputs with `add_deliverable`, ask with `needs_input`.
They never send, sign, pay or publish on the owner's behalf unless the ticket explicitly says so;
they prepare drafts. Only the owner closes tickets (an agent's `done` becomes `review`).
Changing those rules is a product decision for Bernardo, not a refactor.

## 3. Codebase map

Single Next.js App Router app (UI + REST + MCP in one deployable). pnpm. Node 22.

| Path | Role |
| --- | --- |
| `src/modules/<m>/service.ts` | **Business rules.** Functions take `(db, principal, …)` and enforce scopes. |
| `src/modules/core` | Actors, tokens/scopes, owner session, activity log. Shared by every module. |
| `src/db/schema.ts`, `drizzle/` | Drizzle schema (one section per module) and generated SQL migrations. |
| `src/dispatch` | Push dispatch: outbox runner, sweeper, brief, provider adapters. Part of the tasks domain. |
| `src/mcp/server.ts` | MCP tools (surface). |
| `src/app/api/v1` | REST API (surface). `src/lib/api.ts` wraps auth + error mapping. |
| `src/app/(app)` | Web UI (surface): pages + `actions.ts` server actions. |
| `src/app/api/cron`, `src/app/api/webhooks` | Dispatch sweeper, provider webhooks. |
| `src/proxy.ts` | Next 16 request proxy (there is no `middleware.ts`): redirects to `/login`. |
| `scripts/*.mts` | CLI: migrate, seed, token, import, Claude setup. |
| `src/test/` | Test helpers (in-memory Postgres). |

Request flow: **surface (UI action / MCP tool / REST route) → service → Drizzle → Postgres**.
Surfaces stay thin: authenticate, parse input, call a service, shape the output.
**A feature is not done until it is available on every surface that makes sense** (an agent must be
able to do what the owner can, within its scopes). Add it to the service first, then expose it.

## 4. Modules

life-os grows by modules: `tasks`, `notes` today; `calendar` and `finance` next.

- **Core vs modules.** Core = actors, tokens, scopes, session, activity log, generic `links`, `src/db`,
  `src/lib`. Everything else is a module in `src/modules/<module>/`.
- **No cross-module imports.** A module imports core only, never another module and never a surface.
  `pnpm lint` enforces it (`eslint-module-boundaries.mjs`). Relations between modules go through core
  `links` (e.g. note → ticket); surfaces compose modules (e.g. the note page loads linked tickets
  through the tasks service). If two modules need the same code, move it to core in its own commit.
- **Tables.** Each module owns its tables (its own section in `src/db/schema.ts`) and never writes
  another module's tables. It may reference core tables by foreign key.
- **Scopes.** Each module defines its scopes (`<module>:read`, `<module>:write`) in `SCOPES`.
  Finance is **read-only for agents** (`finance:read` only, no write scope for agents).

## 5. Stack and conventions

- **Next.js 16** (App Router, React 19, Server Components by default; `"use client"` only for
  interaction). Read `node_modules/next/dist/docs/` before using an API you are unsure about.
- **TypeScript strict**, alias `@/*` → `src/*`. **Zod** for external input (MCP tool schemas, REST bodies).
- **Drizzle ORM + Postgres.** Production: Supabase Postgres used as plain Postgres (no Supabase-only
  APIs, so hosting stays portable). Local/tests: PGlite (embedded Postgres).
- **Tailwind CSS v4** with the semantic design tokens in `src/app/globals.css` (see §6 Design).
  No UI kit, i18n library or second state library unless the task asks.
- **IDs**: prefixed random strings (`tkt_`, `run_`, `note_`…) from `src/lib/ids.ts`. Tickets are
  shown as `T-<number>`.
- **Priorities**: stored `urgent|high|normal|low`, shown as **P1–P4**.
- **Time**: store `timestamptz`; the owner's zone is **Europe/Rome**. Dates in the UI are local.
- **Language**: code, comments, commits and docs in English. UI copy in English (for now).
  Ticket and note *content* is whatever language the owner writes (often Italian); agents answer in the
  ticket's language.
- Naming: kebab-case folders, camelCase TS, snake_case SQL columns (Drizzle maps them).

## 6. Design

life-os uses the **same design system as restaurant-os** (Wonder design + Notion design system):
calm, dense, warm-neutral, one accent. Follow it exactly.

- **Tokens.** Every colour, radius, shadow, type size and duration comes from `src/app/globals.css`
  (ported from restaurant-os; change tokens there first, then copy here). Use the semantic classes:
  `bg-canvas`, `bg-surface`, `bg-surface-hover`, `text-fg`, `text-fg-secondary`, `text-fg-muted`,
  `border-border`, `border-border-strong`, `bg-solid text-solid-fg` (primary action), `text-accent`
  (links/active only), `*-success|warning|danger|info` (+ `-surface`, `-border`) for states,
  `*-track-<1..36>` (+ `-surface`, `-border`, `-fg`) for categorical colour (projects, people).
- **No raw hex and no stock Tailwind palette** (`zinc-*`, `sky-*`, `red-*`, `white`, `black`…) in
  components. No `dark:` variants: the system is light-only for now.
- **Shared classes**: `.input .btn .btn-ghost .card .label` in `globals.css`; status, priority and run
  badges in `src/components/badges.tsx`. Reuse them before writing new styles. When a reusable
  primitive is needed, put it in `src/components/ui/` modelled on restaurant-os's `src/components/ui`.
- **Type**: Inter (via `next/font`), the compact scale in `globals.css` (`text-2xs`…`text-6xl`),
  weights 400/500/600 only. Icons, if needed: `lucide-react`.
- **If a token, component or pattern is missing or ambiguous, ask in the issue** — do not improvise a
  parallel system, palette or spacing scale. Show Bernardo desktop and phone screenshots of UI changes.

## 7. Commands

```sh
pnpm install              # keep pnpm-lock.yaml in sync
pnpm dev                  # http://localhost:3000
pnpm typecheck            # next typegen && tsc --noEmit
pnpm lint                 # eslint, including module boundaries
pnpm test                 # vitest; every test file gets its own in-memory Postgres
pnpm build                # production build
pnpm db:generate          # SQL migration from src/db/schema.ts changes
pnpm db:migrate | db:seed # apply migrations | seed @me, @claude, @grok
pnpm token <handle>       # mint an API token
pnpm import:tickets <f>   # bulk import tickets from JSON (idempotent)
```

With the local embedded database only one process can open it: stop `pnpm dev` before running scripts.

## 8. Database

- Change `src/db/schema.ts`, run `pnpm db:generate`, commit the generated files in `drizzle/`.
- **Never edit a migration that has been applied** (anything on `main`). Add a new one.
- Migrations are additive: new tables/columns over destructive rewrites. Data-destroying changes need Bernardo.
- Prefer enforcing invariants in Postgres (unique, FK, check) and test them.

## 9. Security, secrets and personal data

- Never commit `.env*` (except `.env.example`), tokens, keys, or put them in logs, comments, PR text
  or agent briefs.
- **Never commit the owner's real data**: tickets, notes, calendar, finance, people's names from
  them, exports or DB dumps. Real data lives only in the database; local import files go in `/private`
  (gitignored). Test fixtures use invented data.
- API tokens are stored as sha256 only; show raw tokens once. Agents get the narrowest scopes they need.
- Every surface authenticates first: owner session (`requireOwner`) for UI actions, bearer token
  (`principalFromBearer`) for MCP/REST, `CRON_SECRET` for cron, signature checks for webhooks.
  Do not add another auth path without Bernardo.
- Agent adapters receive secrets by env var **name** (`config.secretEnv`), never the value in the DB.
- Do not change auth, scopes, the owner-only close rule, the dispatch retry/claim logic, or production
  config unless the task says so.

## 10. Testing

- New business rules, service functions and dispatch logic get colocated Vitest tests
  (`*.test.ts`, see `src/modules/tasks/service.test.ts`, `src/dispatch/runner.test.ts`).
- Use `testDb()` from `src/test/db.ts` (fresh in-memory Postgres per test); mock
  `@/dispatch/schedule` when you don't want real dispatch.
- Never call real providers (Anthropic, webhooks) in tests.

## 11. Definition of done

1. `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` pass.
2. Business rules have tests; invariants are enforced in the service or the database.
3. The feature works on every relevant surface (UI, MCP, REST) with scopes enforced.
4. `README.md` Status (and `docs/ARCHITECTURE.md`, `.env.example` when relevant) are updated.
5. UI uses only the design tokens (§6); UI changes come with screenshots.
6. No unrelated changes; no real personal data committed.

## 12. Do not

- Force-push or rewrite `main`, create long-lived branches, or merge your own PR.
- Edit applied migrations.
- Put business rules in pages, server actions, MCP tools or REST routes.
- Import one module from another, or a surface from a module.
- Commit secrets or the owner's real data.
- Let agents act irreversibly for the owner (send, sign, pay, publish) by default.
- Add dependencies, UI kits, i18n frameworks or broad refactors the task did not ask for.
- Use raw hex, the stock Tailwind palette or `dark:` variants in components, or invent design tokens.
- Call real external services from tests, or skip tests/CI "to save time".
- Invent modules, adapters or surfaces the task did not ask for.
