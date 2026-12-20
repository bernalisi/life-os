# life-os

Personal operating system for one busy human and their AI agents: **tickets** for anything in life and work
(contracts, proposals, presentations, products, monitoring, emails…), **push dispatch** of tickets to AI agents
(Claude, Grok, Gemini, Codex, your own), **notes**, and next **calendar** and **personal finance**.
Agents use it through **MCP** or the REST API, each with its own scoped token.

- Design and the reasons for it: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Rules for agents working on this repo: [AGENTS.md](AGENTS.md)

## Status

_Last updated: 2026-12-20. Agents: update this section in the same PR as any behaviour change (see AGENTS.md §1)._

**Working**
- **Tickets**: projects (by company / area), P1–P4 priorities, due dates with overdue highlighting, statuses
  `inbox → todo → in_progress → waiting → review → done`, comments, deliverables, activity log.
  List view grouped by project (default) and board view; text search plus a Filters popover (several projects and assignees at once, include closed; the service accepts lists).
  On the board, drag a card to another column to change its status (optimistic, snaps back on error).
  Clicking a ticket opens it in a side panel (`/?t=T-12`, Esc closes, arrow keys move to the previous/next ticket; on the board ←/→ switch columns); `/tickets/T-12` is the full page.
  The owner can delete a ticket permanently (UI `D`, MCP `delete_ticket` and `DELETE /api/v1/tickets/:ref`
  with an owner token); agents cannot.
- **Projects** (Tasks → Projects, `/projects`, **G 3**): every open project with its count of open tickets
  (click to see its tickets); create one with a name and optional description. Names are unique
  (case-insensitive). Also MCP `create_project` and `GET/POST /api/v1/projects`; typing a new project name
  on a ticket still creates it.
- **Agents & push dispatch**: assigning a ticket to an agent queues a run and pushes it immediately, with retries
  and a cron sweeper. Adapters: Claude Code routine (runs on your claude.ai plan), Claude Managed Agents (API),
  signed webhook (Grok bot / any endpoint), MCP inbox (pull).
  Agents report with `report_run`; only the owner closes tickets (agent "done" → review).
  Agents show their provider's mark (Claude, Grok, Gemini) next to their handle on the list, board, ticket panel,
  runs, Agents page, assign pickers and the Filters popover and the ticket panel's assignee dropdown
  (`src/components/actor-select.tsx`, `src/components/actor-icon.tsx`; provider from `config.provider`, a Claude
  adapter, or the handle). Grok and Gemini are flagged **not available yet**: no subscription-based adapter exists for
  them (seed adds `@gemini` with no adapter, so assigning it dispatches nothing).
- **MCP server** (`/api/mcp`, 18 tools) and **REST API** (`/api/v1`), bearer tokens with scopes per agent.
- **Notes**: markdown notes, tags, pinning, links to tickets.
- **Navigation**: left sidebar, one entry per module (Tasks, Notes; Finance "Soon"), the active module's pages
  nested under it; core pages (Agents & tokens) under "System". Config in `src/app/(app)/nav.ts`; drawer on phones.
  Keyboard (as in restaurant-os): **⌘K / Ctrl+K** opens the "Search or go to…" palette (also the search
  field in the sidebar / phone top bar); **G T / G N / G A** go to Tasks, Notes, Agents; **G 1–9** go to a
  page of the current module (Tasks: G 1 List, G 2 Board, G 3 Projects). Hints are shown next to each nav entry.
  **C** (or the + next to search) opens the Linear-style **New ticket dialog** from any page: title, description,
  and chips set with **⌥P** priority, **⌥A** assignee, **⌥R** project (typing a new name creates it), **⌥T** due date
  (Today/Tomorrow/… or a typed date like 5/1); **↵** creates, "Create more" keeps it open. There is no inline form.
  Ticket shortcuts (Linear / Todoist style) act on the open, hovered or J/K-selected ticket:
  **P** priority (then 1–4), **S** status, **A** assign, **T** due date, **D** delete (confirmed), **↵/O** open.
  **[** collapses/expands the sidebar (remembered in a cookie). **?** lists every shortcut (`src/app/(app)/shortcuts.ts`).
- **Ops**: owner password login, agents & tokens page, bulk ticket import, Vercel cron / Cloud Run Dockerfile.
- **Design**: same design system as restaurant-os (Wonder + Notion): semantic tokens in `src/app/globals.css`,
  Inter, light theme. Rules in AGENTS.md §6.
- **Workflow**: single `main` branch (production); CI runs typecheck, lint, tests and build on every push.
- **Quality**: lint (incl. module boundaries), typecheck, Vitest tests on an in-memory Postgres.

**Not verified yet**
- Claude Code routine push has not fired against the live endpoint yet (needs a routine + `pnpm routine:fire`).
- Claude Managed Agents push has not run against the live Anthropic API (needs deployment + API key).
- Not deployed yet (Vercel + Supabase deploy is configured: env vars, then deploy).

**Next**
1. Deploy (Vercel + Supabase).
2. Calendar module: Google Calendar sync, "Today" page (agenda + due tickets), agent tools; then time-blocking.
3. OAuth for the MCP endpoint (claude.ai / ChatGPT connectors); CLI runner adapter (subscriptions).
4. Finance module (read-only for agents).

## Quick start (local, zero setup)

Requires Node 22+.

```bash
corepack enable                   # pnpm
pnpm install
cp .env.example .env.local        # set OWNER_PASSWORD and SESSION_SECRET (openssl rand -base64 32)
pnpm db:migrate                   # embedded Postgres in ./.data when DATABASE_URL is unset
pnpm db:seed --token              # creates @me, @claude, @grok, @gemini and prints an owner API token
pnpm dev                          # http://localhost:3000
```

Import tickets: put a JSON file in `/private` (gitignored) and run `pnpm import:tickets private/tickets.json`
(stop `pnpm dev` first when using the embedded database). Format: see `scripts/import-tickets.mts`.

## Connect agents

**MCP endpoint:** `https://<your-app>/api/mcp` with header `Authorization: Bearer <token>`.
Create one token per agent in **Agents → API tokens** (or `pnpm token <handle>`).

- **Claude Code:** `claude mcp add --transport http life-os https://<your-app>/api/mcp --header "Authorization: Bearer los_…"`
- **Grok bot / any MCP client:** the same URL with that agent's own token; it picks up work with `get_my_work`.
- **Push to Claude (Managed Agents):** deploy first (Anthropic must reach your MCP URL), then
  `APP_URL=https://<your-app> DATABASE_URL=… pnpm setup:claude` and add the printed `ANTHROPIC_*` ids to your env.
- **Push to Claude on your subscription (Claude Code routine):** at claude.ai/code/routines create a routine
  (a short prompt, a private repo with instructions only, never your data, and the connectors it may use), add an
  **API** trigger, and set `CLAUDE_ROUTINE_ID` / `CLAUDE_ROUTINE_TOKEN`. Check it with `pnpm routine:fire`, then give
  the agent the *Claude Code routine* adapter. Step-by-step: [docs/claude-routine-setup.md](docs/claude-routine-setup.md). Each assigned ticket starts one cloud session (link on the run).
  The trigger API is experimental: no duplicate protection on retries, no status or cancel call, 30 fires/hour per routine.
- **Push to anything else:** an agent with the *webhook* adapter, config `{"url": "https://…", "secretEnv": "MY_SECRET"}`.
  It receives a signed JSON task and reports back via MCP or `POST /api/v1/runs/:id/report`.

MCP tools: `whoami`, `get_my_work`, `list_tickets`, `get_ticket`, `list_projects`, `list_actors`, `create_project`, `create_ticket`,
`update_ticket`, `assign_ticket`, `comment_ticket`, `add_deliverable`, `report_run`, `search_notes`, `get_note`,
`create_note`, `update_note`, and `delete_ticket` for owner tokens only. Tools are exposed according to the token's scopes.

## Deploy

**Vercel + Supabase** (Supabase is used as plain Postgres; the build creates and updates the tables)
1. In Vercel, import the GitHub repo (production branch `main`). Before the first deploy, add these
   Environment Variables (Production):
   - `DATABASE_URL`: Supabase → Connect → **Transaction pooler** string (`…pooler.supabase.com:6543/postgres`)
     with your database password in place of `[YOUR-PASSWORD]`.
   - `OWNER_PASSWORD`: your login password. `SESSION_SECRET` and `CRON_SECRET`: two different random strings
     of 32+ characters (e.g. from a password manager).
   - Optional: `APP_URL` (defaults to the Vercel production URL), `CLAUDE_ROUTINE_ID` / `CLAUDE_ROUTINE_TOKEN`
     (see [docs/claude-routine-setup.md](docs/claude-routine-setup.md)).
2. Deploy. `vercel.json` runs `pnpm vercel-build`: migrations (`db:migrate`), the idempotent seed (`db:seed`), then
   `next build`. A production build fails if `DATABASE_URL` is missing; preview builds without it skip the database
   steps, so set `DATABASE_URL` for **Production only** (otherwise PR previews would migrate the real database).
   Every later production deploy applies new migrations.
3. Every life-os table has row level security on with no policies, so Supabase's Data API (reachable with the
   public key) cannot read or write them; the app connects as the table owner and is unaffected.
4. The dispatch sweeper runs daily at 04:00 UTC (the Vercel Hobby limit). Dispatch on assignment is instant either
   way; the sweeper only retries failed pushes. For 5-minute retries, use Vercel Pro (`*/5 * * * *`) or call
   `GET /api/cron/dispatch` with `Authorization: Bearer $CRON_SECRET` from any scheduler.

**Cloud Run**: `docker build -t life-os .`, deploy, set the same env vars, and add a Cloud Scheduler job calling
`GET /api/cron/dispatch` with `Authorization: Bearer $CRON_SECRET` every 5 minutes.

## Scripts

| | |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm typecheck` / `lint` / `test` | checks (lint includes module boundaries) |
| `pnpm db:generate` | new migration from `src/db/schema.ts` |
| `pnpm db:migrate` / `db:seed` | apply migrations / seed actors |
| `pnpm token <handle> [scopes]` | mint an API token |
| `pnpm import:tickets <file.json>` | bulk import tickets (idempotent) |
| `pnpm setup:claude` | create the Claude Managed Agent, environment and vault |
| `pnpm routine:fire ["msg"]` | fire the Claude Code routine once to test its id and token (starts a real session) |
