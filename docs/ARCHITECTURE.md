# Architecture

life-os is a **personal operating system** used by one human (the owner) and any number of AI agents.
It is API-first: the web UI, the MCP server and the REST API are three clients of the same service layer,
so anything you can do in the UI, an agent can do too (within its token's scopes).

```
            ┌──────────── Web UI (Next.js, server actions) ── you
            │
 services ──┼──────────── MCP  /api/mcp  (Streamable HTTP) ─── Claude, Grok bot, Claude Code/Desktop, ChatGPT…
 (modules)  │
            └──────────── REST /api/v1/* ────────────────────── webhook agents, scripts, Zapier/n8n
               │
               └── dispatcher (outbox: agent_runs) ── push ──▶ Claude Code routine | Claude Managed Agents | webhook | MCP inbox
```

## Modules

| Module | Status | Contents |
|---|---|---|
| `core` | ✅ | actors (human + agents), API tokens & scopes, activity log, links graph |
| `tasks` | ✅ | tickets, comments, deliverables, agent runs, projects |
| `notes` | ✅ (basic) | markdown notes, tags, links to tickets (through core `links`) |
| `calendar` | 🔜 | Google Calendar sync (incremental + push notifications), Outlook, ICS; Today page; agent tools |
| `finance` | 🔜 | accounts, holdings, transactions, snapshots, read-only for agents (`finance:read`) |

Each module owns its tables (`src/db/schema.ts` sections) and a service file (`src/modules/<m>/service.ts`).
Services take `(db, principal, …)` and enforce scopes, so every surface gets the same rules for free.
Modules import only core, never each other (enforced by `pnpm lint`); relations between modules use core `links`,
and surfaces (UI / MCP / REST) compose modules. Tickets belong to **projects** (a company or area of life),
created on the Projects page (`/projects`), with MCP `create_project` / `POST /api/v1/projects`, or by name on first
use on a ticket. Project names are unique case-insensitively (enforced in `createProject`).

In the web UI each module is one top-level entry in the left sidebar (`MODULE_NAV` in `src/app/(app)/nav.ts`),
with its pages nested under it; core pages sit under "System". A new module adds one entry there.

## Actors, tokens, scopes

- Every human and agent is an **actor** with a handle (`me`, `claude`, `grok`…). Everything they do is in `activity`.
- Agents authenticate with **API tokens** (`los_…`, stored as sha256, shown once) carrying scopes:
  `tasks:read`, `tasks:write`, `notes:read`, `notes:write`, `finance:read`.
- The MCP server only *exposes* the tools a token's scopes allow.
- **Only the owner closes tickets.** An agent setting `done` lands the ticket in `review`; you approve or send it back.
- **Only the owner deletes tickets** (`deleteTicket`): comments, deliverables and runs cascade, links to the ticket
  are removed, sub-tickets are detached; the activity log keeps a `deleted` entry. `delete_ticket` is not even
  registered on MCP for agent tokens.

## Push dispatch (deterministic)

Assigning a ticket to an agent with an adapter creates an `agent_runs` row (the outbox) in the same request:

```
queued ──claim(atomic UPDATE)──▶ dispatching ──adapter ok──▶ dispatched / running ──agent reports──▶ needs_input | succeeded | failed
   ▲                                   │
   └──── adapter error: backoff 1m,2m,4m,8m… (max 5 attempts) ───┘   then failed + system comment
```

- The push happens right after the response (`after()`), and the cron **sweeper** (`/api/cron/dispatch`; daily on Vercel Hobby, every 5 min where the host allows)
  retries due runs, requeues runs stuck in `dispatching`, and asks providers about runs that went silent.
- The DB row is the source of truth; adapters must be idempotent on `run.id` (sent as the idempotency key).
- Run outcomes map onto the ticket: `running → in_progress`, `needs_input → waiting`, `succeeded → review`, `failed → todo`.
- Re-assigning or closing a ticket cancels its open runs.

### Adapters (`src/dispatch/adapters`)

| Adapter | For | How work arrives | How results come back |
|---|---|---|---|
| `claude_managed` | Claude (Anthropic-hosted agent + sandbox) | a new Managed Agents session per run; tickets with a *definition of done* start as an **outcome** graded against it | the agent calls life-os MCP tools (`report_run`, `add_deliverable`); webhooks + sweeper reconcile |
| `claude_routine` | Claude Code on the owner's claude.ai plan (no API billing) | `POST /v1/claude_code/routines/{trig_id}/fire` with the brief as `text`; one cloud session per run, its URL stored on the run | the session calls life-os MCP, or `POST /api/v1/runs/:id/report`. The trigger API has no idempotency key, no read and no cancel, so retries can start a duplicate session (the brief tells it to stop if the run is already finished) and there is no reconcile |
| `webhook` | Grok bot, your own agents on Cloud Run, OpenAI/Gemini agents, n8n/Zapier | signed `POST` (HMAC-SHA256) with the ticket, the brief and callback URLs | MCP, or `POST /api/v1/runs/:id/report` |
| `mcp_inbox` | any MCP client with no endpoint (pull) | run waits in `get_my_work`; optional ping to `config.notifyUrl` | MCP |

Adding a provider = one file implementing `Adapter { dispatch, reconcile?, cancel? }`.

## Stack choices (2026)

- **Next.js 16 (App Router) + React 19 + TypeScript**: one deployable for UI + API + MCP.
- **Postgres + Drizzle ORM**: typed SQL, plain migrations, no vendor lock-in. PGlite (embedded Postgres) for zero-setup local dev.
- **MCP TypeScript SDK**, Streamable HTTP, stateless, so it runs on serverless.
- **Anthropic TypeScript SDK** for Claude Managed Agents.
- Tailwind CSS v4 with semantic design tokens shared with restaurant-os (Wonder + Notion design system); see AGENTS.md §6.

## Hosting

Start with **Vercel + Supabase (Postgres only)**, move to **Cloud Run + Cloud SQL / Supabase** whenever you like: same code
(`output: "standalone"` + `Dockerfile`). Supabase is used purely as Postgres (no Supabase-specific APIs), so the database moves too.
On Vercel the build applies migrations and the seed before `next build` (`pnpm vercel-build`). Every table has row
level security enabled with no policies, which closes Supabase's Data API (public key) while the app, connecting as
the table owner, is unaffected; `src/db/rls.test.ts` fails if a new table forgets `.enableRLS()`.

## Roadmap

1. Deploy; daily use: tasks + Claude + Grok over MCP.
2. Calendar module (Google first): Today page with agenda + due tickets, agent tools (agenda, free time), then time-blocking tickets into Google Calendar.
3. OAuth for the MCP endpoint (so claude.ai / ChatGPT custom connectors can connect with a login instead of a token).
4. Approval inbox: one page for everything in `review` / `waiting`, plus push notifications (PWA / Telegram).
5. More adapters: CLI runner (Claude Code / Gemini CLI / Codex on subscriptions), OpenAI, Gemini.
6. Recurring tickets & monitors (scheduled runs: "every Monday, check X").
7. Notes: full-text search (Postgres `tsvector`), embeddings for semantic search, daily journal.
8. Finance module: broker CSV/API import, holdings & performance, read-only agent access.
