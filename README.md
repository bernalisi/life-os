# life-os

Personal operating system for one busy human and their AI agents: **tickets** for anything in life
(contracts, proposals, presentations, products, monitoring, emails…), **push dispatch** of tickets to cloud agents
(Claude, Grok, Gemini, Codex, your own), **notes**, and soon **personal finance**.
Agents use it directly through **MCP** or the REST API, each with its own scoped token.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design.

## Quick start (local, zero setup)

```bash
pnpm install
cp .env.example .env.local        # set OWNER_PASSWORD and SESSION_SECRET (openssl rand -base64 32)
pnpm db:migrate                   # embedded Postgres in ./.data when DATABASE_URL is unset
pnpm db:seed --token              # creates @me, @claude, @grok and prints an owner API token
pnpm dev                          # http://localhost:3000
```

## Connect agents

**MCP endpoint:** `https://<your-app>/api/mcp` with header `Authorization: Bearer <token>`.
Create one token per agent in **Agents → API tokens** (or `pnpm token <handle>`).

- **Claude Code:** `claude mcp add --transport http life-os https://<your-app>/api/mcp --header "Authorization: Bearer los_…"`
- **Grok bot / any MCP client:** point it at the same URL with that agent's own token. It picks up work with `get_my_work`.
- **Push to Claude (Managed Agents):** deploy first (Anthropic must reach your MCP URL), then
  `APP_URL=https://<your-app> DATABASE_URL=… pnpm setup:claude` and add the printed `ANTHROPIC_*` ids to your env.
  Assign a ticket to `@claude` and it starts a hosted session immediately.
- **Push to anything else:** create an agent with the *webhook* adapter, config `{"url": "https://…", "secretEnv": "MY_SECRET"}`.
  It receives a signed JSON task and reports back via MCP or `POST /api/v1/runs/:id/report`.

### MCP tools

`whoami`, `get_my_work`, `list_tickets`, `get_ticket`, `list_actors`, `create_ticket`, `update_ticket`, `assign_ticket`,
`comment_ticket`, `add_deliverable`, `report_run`, `search_notes`, `get_note`, `create_note`, `update_note`.
Tools are exposed according to the token's scopes.

## Deploy

**Vercel + Supabase**
1. Create a Supabase project and copy the pooled (transaction, port 6543) connection string into `DATABASE_URL`.
2. `DATABASE_URL=… pnpm db:migrate && DATABASE_URL=… pnpm db:seed`
3. Import the repo in Vercel and set `OWNER_PASSWORD`, `SESSION_SECRET`, `APP_URL`, `DATABASE_URL`, `CRON_SECRET`
   (+ `ANTHROPIC_*` for Claude). `vercel.json` schedules the dispatch sweeper every 5 minutes (needs the Pro plan;
   Hobby allows daily crons only. Dispatch still happens instantly on assignment, the sweeper only handles retries).

**Cloud Run**: `docker build -t life-os .`, deploy, set the same env vars, and add a Cloud Scheduler job
calling `GET /api/cron/dispatch` with `Authorization: Bearer $CRON_SECRET` every 5 minutes.

## Scripts

| | |
|---|---|
| `pnpm dev` / `build` / `start` | Next.js |
| `pnpm db:generate` | new migration from `src/db/schema.ts` |
| `pnpm db:migrate` / `db:seed` | apply migrations / seed actors |
| `pnpm token <handle> [scopes]` | mint an API token |
| `pnpm setup:claude` | create the Claude Managed Agent, environment and vault |
| `pnpm typecheck` / `lint` | checks |
