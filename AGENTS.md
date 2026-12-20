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

## 1. Keep the docs true (every change)

Other agents start from the docs, so stale docs cause wrong work. In the **same commit/PR** as the change:

- **`README.md` → "Status"**: update when you add, change or remove a feature, a command, an env var
  or a surface (UI page, MCP tool, REST route). Update its "Last updated" date. Keep it a summary:
  a few lines per area, not a changelog.
- **`docs/ARCHITECTURE.md`**: update when you change the data model, a module, the dispatch flow,
  auth/scopes, an adapter, or hosting.
- **`AGENTS.md`**: update when a rule here no longer matches the code. Changing a rule needs Boss.
- **`.env.example`**: every new env var, with a comment.

A PR that changes behaviour without these updates is not done.

## 2. Workflow

### Branches and PRs

- `main` is **production** (Vercel deploys it). Agents never push to `main`, never merge into it.
- `development` is the **integration branch and the default base for PRs**.
- Branch from the tip of `development`. Name it `issue-<n>` for a GitHub issue
  (`issue-<n>-pr2` if taken), otherwise `claude/<topic>` / `codex/<topic>`.
- PR title: `#<issue> - <short title>` (the issue number, never the PR number). Body starts with
  `Closes #<issue>` (or `Part of #<issue>`) and follows `.github/PULL_REQUEST_TEMPLATE.md`.
- One issue → one small PR. No drive-by refactors, unrelated files, lockfile churn or dependency bumps
  unless the task needs them.
- **Agents never merge.** Boss (Bernardo, @bernalisi) merges and promotes `development` → `main`.
- Sensitive paths (see `CODEOWNERS`) always need Boss: auth/session, tokens & scopes, MCP route,
  dispatch adapters, migrations, `.github/`, `AGENTS.md`, `.env.example`, `next.config.ts`, `vercel.json`.
- Max 3 review rounds per PR, then escalate to Boss.

### Report back

When finished or blocked, comment on the issue and the PR with: what changed, the PR URL and base,
commands run and their results, what is still missing, risks and follow-ups.

### Agents working *inside* life-os (as users, not as coders)

Agents that receive tickets through MCP/webhooks follow the brief in `src/dispatch/brief.ts`:
report with `report_run`, attach outputs with `add_deliverable`, ask with `needs_input`.
They never send, sign, pay or publish on the owner's behalf unless the ticket explicitly says so;
they prepare drafts. Only the owner closes tickets (an agent's `done` becomes `review`).
Changing those rules is a product decision for Boss, not a refactor.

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
  through the tasks service). If two modules need the same code, move it to core in its own PR.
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
- **Tailwind CSS v4**; shared classes `.input .btn .btn-ghost .card .label` in `globals.css`.
  No UI kit, i18n library or second state library unless the task asks.
- **IDs**: prefixed random strings (`tkt_`, `run_`, `note_`…) from `src/lib/ids.ts`. Tickets are
  shown as `T-<number>`.
- **Priorities**: stored `urgent|high|normal|low`, shown as **P1–P4**.
- **Time**: store `timestamptz`; the owner's zone is **Europe/Rome**. Dates in the UI are local.
- **Language**: code, comments, commits and docs in English. UI copy in English (for now).
  Ticket and note *content* is whatever language the owner writes (often Italian); agents answer in the
  ticket's language.
- Naming: kebab-case folders, camelCase TS, snake_case SQL columns (Drizzle maps them).

## 6. Commands

```sh
pnpm install              # keep pnpm-lock.yaml in sync
pnpm dev                  # http://localhost:3000
pnpm typecheck            # tsc --noEmit (run `npx next typegen` first on a fresh clone)
pnpm lint                 # eslint, including module boundaries
pnpm test                 # vitest; every test file gets its own in-memory Postgres
pnpm build                # production build
pnpm db:generate          # SQL migration from src/db/schema.ts changes
pnpm db:migrate | db:seed # apply migrations | seed @me, @claude, @grok
pnpm token <handle>       # mint an API token
pnpm import:tickets <f>   # bulk import tickets from JSON (idempotent)
```

With the local embedded database only one process can open it: stop `pnpm dev` before running scripts.

## 7. Database

- Change `src/db/schema.ts`, run `pnpm db:generate`, commit the generated files in `drizzle/`.
- **Never edit a migration that has been applied** (anything on `development`/`main`). Add a new one.
- Migrations are additive: new tables/columns over destructive rewrites. Data-destroying changes need Boss.
- Prefer enforcing invariants in Postgres (unique, FK, check) and test them.

## 8. Security, secrets and personal data

- Never commit `.env*` (except `.env.example`), tokens, keys, or put them in logs, comments, PR text
  or agent briefs.
- **Never commit the owner's real data**: tickets, notes, calendar, finance, people's names from
  them, exports or DB dumps. Real data lives only in the database; local import files go in `/private`
  (gitignored). Test fixtures use invented data.
- API tokens are stored as sha256 only; show raw tokens once. Agents get the narrowest scopes they need.
- Every surface authenticates first: owner session (`requireOwner`) for UI actions, bearer token
  (`principalFromBearer`) for MCP/REST, `CRON_SECRET` for cron, signature checks for webhooks.
  Do not add another auth path without Boss.
- Agent adapters receive secrets by env var **name** (`config.secretEnv`), never the value in the DB.
- Do not change auth, scopes, the owner-only close rule, the dispatch retry/claim logic, or production
  config unless the task says so.

## 9. Testing

- New business rules, service functions and dispatch logic get colocated Vitest tests
  (`*.test.ts`, see `src/modules/tasks/service.test.ts`, `src/dispatch/runner.test.ts`).
- Use `testDb()` from `src/test/db.ts` (fresh in-memory Postgres per test); mock
  `@/dispatch/schedule` when you don't want real dispatch.
- Never call real providers (Anthropic, webhooks) in tests.

## 10. Definition of done

1. `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build` pass.
2. Business rules have tests; invariants are enforced in the service or the database.
3. The feature works on every relevant surface (UI, MCP, REST) with scopes enforced.
4. `README.md` Status (and `docs/ARCHITECTURE.md`, `.env.example` when relevant) are updated.
5. PR follows the template; no unrelated changes; no real personal data committed.

## 11. Do not

- Push to `main`, merge any PR, rewrite history or force-push shared branches.
- Edit applied migrations.
- Put business rules in pages, server actions, MCP tools or REST routes.
- Import one module from another, or a surface from a module.
- Commit secrets or the owner's real data.
- Let agents act irreversibly for the owner (send, sign, pay, publish) by default.
- Add dependencies, UI kits, i18n frameworks or broad refactors the task did not ask for.
- Call real external services from tests, or skip tests/CI "to save time".
- Invent modules, adapters or surfaces the task did not ask for.
