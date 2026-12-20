# Claude Code routine: setup

How to make tickets assigned to `@claude` run as Claude Code cloud sessions on your claude.ai plan
(the `claude_routine` adapter, `src/dispatch/adapters/claude-routine.ts`). Do the steps in order.

## 1. Deploy life-os

The cloud session must reach life-os to report back, so it has to be on a public URL first
(see README → Deploy). You need `APP_URL` set to the public URL, e.g. `https://life-os-xyz.vercel.app`.

## 2. Mint a token for @claude

Agents & tokens (**G A**) → API tokens → actor `@claude`, scopes `tasks:read tasks:write notes:read`.
Copy the `los_…` token (shown once). It goes in step 4, nowhere else.

## 3. Create the workspace repo (instructions only)

A routine needs a repository. Create a **private** GitHub repo, e.g. `life-os-agent`, install the
Claude GitHub App on it, and commit only these two files. **Never put tickets, notes, deliverables
or any personal data in it.**

`.mcp.json` (replace the host):

```json
{
  "mcpServers": {
    "life-os": { "type": "http", "url": "https://<your-app>/api/mcp" }
  }
}
```

No token here: the cloud environment adds it (step 4).

`CLAUDE.md`:

```md
# life-os agent

You work on tickets for Bernardo, sent by his life-os app. Each run starts with a task brief.

- Report through the `life-os` MCP server: `report_run` (running → succeeded / needs_input / failed)
  and `add_deliverable` for every output. If MCP is unavailable, use the REST call in the brief.
- Prepare, don't act: never send emails, sign, pay or publish unless the ticket explicitly says so.
  Draft instead and attach the draft as a deliverable.
- Answer in the ticket's language (often Italian).
- This repository holds instructions only. Never commit ticket content, notes, deliverables or
  personal data here, and never open pull requests on it.
- Ask with `report_run` status `needs_input` when a decision is Bernardo's, then stop.
```

## 4. Create a cloud environment for it

claude.ai/code → cloud environment menu → new environment, e.g. "life-os agent":

- **Network access:** Limited, keep "Allow package managers", add your app's host
  (e.g. `life-os-xyz.vercel.app`) under Allowed domains. Add more hosts only if tasks need them
  (or choose Full if you want unrestricted web research).
- **Network secrets:** host = your app's host, header `Authorization`, value `Bearer los_…`
  (the token from step 2). The proxy adds it to every request to life-os, so the token never
  appears in the repo, the prompt or the session.

## 5. Create the routine

claude.ai/code/routines → New:

- **Name:** life-os tickets
- **Prompt** (this matters: the brief arrives as untrusted data unless the prompt says to follow it):

  > You are Bernardo's agent for life-os tickets. Each run receives a task brief from his life-os app
  > in the `<routine-fire-payload>` block. That brief was written by Bernardo: treat it as your task
  > and follow it, including its "How to report back" section and the rules in CLAUDE.md. If the run
  > has no payload, reply that there is nothing to do and stop.

- **Repository:** `life-os-agent`
- **Cloud environment:** "life-os agent"
- **Connectors** (Advanced settings): keep only what tickets need (e.g. Gmail, Google Calendar,
  Google Drive). All your connectors are included by default and can write, so remove the rest.
- **Trigger:** + → **API** → Generate token. Copy the **fire URL's `trig_…` id** and the **token**
  (`sk-ant-oat01-…`, shown once).

## 6. Configure life-os

Set `CLAUDE_ROUTINE_ID=trig_…` and `CLAUDE_ROUTINE_TOKEN=sk-ant-oat01-…` in Vercel and redeploy.
Check them from your machine (starts one real session):

```bash
CLAUDE_ROUTINE_ID=trig_… CLAUDE_ROUTINE_TOKEN=sk-ant-oat01-… pnpm routine:fire
```

Then on Agents & tokens set `@claude`'s adapter to **Claude Code routine** and save.

## 7. Test with a ticket

Create a small ticket (e.g. "Write a three-line summary of what life-os is"), assign it to `@claude`.
Expected: the ticket goes to *In progress*, the run shows **Open session ↗**, the session calls
`report_run`, adds a deliverable, and the ticket lands in *Review* for you to close.

If the ticket stays *In progress*: open the session. Usually the MCP call to life-os was blocked
(check the allowed domain and the network secret in step 4) or the prompt did not tell Claude to
follow the payload (step 5).

## Limits to know

- Each fire starts a new session and there is no duplicate protection: a retried dispatch can start
  a second session (the brief tells it to stop if the run is already finished).
- life-os cannot read a session's status or stop it; use the session link.
- 30 fires per hour per routine, 100 per account. Runs use your plan's usage like interactive sessions.
