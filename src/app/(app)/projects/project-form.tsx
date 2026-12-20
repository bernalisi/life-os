"use client";

import { useActionState, useEffect, useRef } from "react";
import { createProjectAction } from "../actions";

export function ProjectForm() {
  const [state, action, pending] = useActionState(createProjectAction, {});
  const form = useRef<HTMLFormElement>(null);
  // clear the fields after a successful create; keep them on error
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="card space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-48 flex-1">
          <label className="label" htmlFor="project-name">Name</label>
          <input id="project-name" name="name" className="input" placeholder="e.g. a company or area of life" maxLength={80} required />
        </div>
        <div className="min-w-48 flex-[2]">
          <label className="label" htmlFor="project-description">Description</label>
          <input id="project-description" name="description" className="input" placeholder="Optional" />
        </div>
        <button className="btn" disabled={pending}>New project</button>
      </div>
      {state.error && <p className="text-sm text-danger">{state.error}</p>}
    </form>
  );
}
