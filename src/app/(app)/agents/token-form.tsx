"use client";

import { useActionState } from "react";
import { createTokenAction } from "../actions";

const SCOPES = ["tasks:read", "tasks:write", "notes:read", "notes:write", "finance:read"] as const;
const DEFAULT_ON = new Set(["tasks:read", "tasks:write", "notes:read", "notes:write"]);

export function TokenForm({ actors }: { actors: { id: string; handle: string }[] }) {
  const [state, action, pending] = useActionState(createTokenAction, {});
  return (
    <form action={action} className="card space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <div>
          <label className="label">For</label>
          <select name="actor_id" className="input">
            {actors.map((a) => <option key={a.id} value={a.id}>@{a.handle}</option>)}
          </select>
        </div>
        <div className="flex-1">
          <label className="label">Name</label>
          <input name="name" className="input" placeholder="e.g. grok bot, claude desktop" />
        </div>
        <button className="btn" disabled={pending}>Create token</button>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        {SCOPES.map((s) => (
          <label key={s} className="flex items-center gap-1">
            <input type="checkbox" name={`scope:${s}`} defaultChecked={DEFAULT_ON.has(s)} /> {s}
          </label>
        ))}
      </div>
      {state.error && <p className="text-sm text-red-600">{state.error}</p>}
      {state.token && (
        <div className="rounded-md bg-emerald-50 p-3 text-sm dark:bg-emerald-950">
          Copy it now, it won&apos;t be shown again:
          <code className="mt-1 block break-all font-mono">{state.token}</code>
        </div>
      )}
    </form>
  );
}
