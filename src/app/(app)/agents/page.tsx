import { asc, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { actors, apiTokens, ADAPTERS } from "@/db/schema";
import { requireOwner } from "@/modules/core/session";
import { ADAPTER_LABELS } from "@/dispatch/adapters";
import { appUrl } from "@/lib/env";
import { fmtDateTime } from "@/components/badges";
import { ActorTag, isAvailableProvider, providerOf, UnavailableTag } from "@/components/actor-icon";
import { revokeTokenAction, saveAgentAction } from "../actions";
import { TokenForm } from "./token-form";

export default async function AgentsPage() {
  await requireOwner();
  const db = await getDb();
  const [people, tokens] = await Promise.all([
    db.select().from(actors).orderBy(asc(actors.kind), asc(actors.handle)),
    db.select({ token: apiTokens, actor: actors }).from(apiTokens).innerJoin(actors, eq(actors.id, apiTokens.actorId)).orderBy(desc(apiTokens.createdAt)),
  ]);
  const agents = people.filter((a) => a.kind === "agent");

  return (
    <div className="space-y-8">
      <section className="card space-y-1 text-sm">
        <h2 className="font-semibold">Connect an agent over MCP</h2>
        <p>Endpoint: <code className="rounded bg-surface-tertiary px-1">{appUrl()}/api/mcp</code> · header <code className="rounded bg-surface-tertiary px-1">Authorization: Bearer &lt;token&gt;</code></p>
        <p className="text-fg-muted">Each agent gets its own token, so every action is attributed and scoped. Tokens are shown once.</p>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Agents</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {[...agents, null].map((a) => (
            <form key={a?.id ?? "new"} action={saveAgentAction} className="card space-y-2">
              <input type="hidden" name="id" value={a?.id ?? ""} />
              <div className="flex items-center gap-2 font-medium">
                {a ? <ActorTag actor={a} /> : "＋ New agent"}
                {a && !isAvailableProvider(providerOf(a)) && <UnavailableTag className="ml-auto" />}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input name="name" defaultValue={a?.name} className="input" placeholder="Name (e.g. Gemini)" required />
                <input name="handle" defaultValue={a?.handle} className="input" placeholder="handle (e.g. gemini)" required />
              </div>
              <select name="adapter" defaultValue={a?.adapter ?? "mcp_inbox"} className="input">
                {ADAPTERS.map((x) => <option key={x} value={x}>{ADAPTER_LABELS[x]}</option>)}
              </select>
              <textarea name="config" rows={2} defaultValue={a ? JSON.stringify(a.config) : ""} className="input font-mono text-xs" placeholder='{"url": "https://…", "secretEnv": "GROK_WEBHOOK_SECRET"}' />
              <textarea name="instructions" rows={2} defaultValue={a?.instructions} className="input" placeholder="Standing instructions sent with every task" />
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="active" defaultChecked={a?.active ?? true} /> Active</label>
                <button className="btn">{a ? "Save" : "Create"}</button>
              </div>
            </form>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">API tokens</h2>
        <TokenForm actors={people.map((a) => ({ id: a.id, handle: a.handle }))} />
        <div className="card divide-y divide-border p-0 text-sm">
          {tokens.length === 0 && <p className="p-4 text-fg-muted">No tokens.</p>}
          {tokens.map(({ token: t, actor }) => (
            <div key={t.id} className="flex flex-wrap items-center gap-3 px-4 py-2">
              <span className="font-mono text-xs">{t.prefix}…</span>
              <span>@{actor.handle}</span>
              <span className="text-fg-muted">{t.name}</span>
              <span className="text-xs text-fg-muted">{t.scopes.join(" ")}</span>
              <span className="ml-auto text-xs text-fg-muted">{t.lastUsedAt ? `used ${fmtDateTime(t.lastUsedAt)}` : "never used"}</span>
              {t.revokedAt ? (
                <span className="text-xs text-danger">revoked</span>
              ) : (
                <form action={revokeTokenAction.bind(null, t.id)}><button className="text-xs text-danger hover:underline">Revoke</button></form>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
