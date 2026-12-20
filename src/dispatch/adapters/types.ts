import type { Actor, AgentRun, RunStatus, Ticket } from "@/db/schema";

export interface DispatchContext {
  run: AgentRun;
  ticket: Ticket;
  agent: Actor;
  /** full task brief (markdown) built from the ticket + instructions */
  brief: string;
}

export interface DispatchResult {
  status: "dispatched" | "running";
  externalId?: string;
  externalUrl?: string;
}

export interface Reconciled {
  status: Exclude<RunStatus, "queued" | "dispatching" | "dispatched">;
  message: string;
}

export interface Adapter {
  /** Push the work to the agent. Throw to retry later. Must tolerate being called twice for the same run.id. */
  dispatch(ctx: DispatchContext): Promise<DispatchResult>;
  /** Optional: ask the provider what happened to a run the agent never reported on. */
  reconcile?(run: AgentRun, agent: Actor): Promise<Reconciled | null>;
  /** Optional: stop provider-side work when a run is cancelled. */
  cancel?(run: AgentRun, agent: Actor): Promise<void>;
}
