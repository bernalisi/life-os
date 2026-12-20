import {
  pgTable,
  text,
  timestamp,
  integer,
  serial,
  boolean,
  jsonb,
  bigserial,
  index,
  primaryKey,
} from "drizzle-orm/pg-core";

/**
 * Data model overview
 *
 *  actors ──< api_tokens          every human and every AI agent is an actor
 *  projects ──< tickets           tickets are the unit of work for any area of life
 *  tickets ──< comments           discussion + agent results
 *  tickets ──< deliverables       links/files/text an agent or human produced
 *  tickets ──< agent_runs         one row per push-dispatch to an agent
 *  notes                          markdown notes
 *  links                          generic graph edges (note <-> ticket, ticket <-> ticket, ...)
 *  activity                       append-only audit log: who did what, when
 */

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
};

// ---------------------------------------------------------------- core

export const ACTOR_KINDS = ["human", "agent"] as const;
export type ActorKind = (typeof ACTOR_KINDS)[number];

/** How work is pushed to an agent. `null` = human (nothing to dispatch). */
export const ADAPTERS = ["claude_managed", "claude_routine", "webhook", "mcp_inbox"] as const;
export type AdapterType = (typeof ADAPTERS)[number];

export const actors = pgTable("actors", {
  id: text("id").primaryKey(),
  kind: text("kind").$type<ActorKind>().notNull(),
  /** short unique handle, e.g. "me", "claude", "grok" */
  handle: text("handle").notNull().unique(),
  name: text("name").notNull(),
  adapter: text("adapter").$type<AdapterType>(),
  /** adapter settings (never secrets: reference env var names instead) */
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  /** standing instructions prepended to every task sent to this agent */
  instructions: text("instructions").notNull().default(""),
  active: boolean("active").notNull().default(true),
  ...timestamps,
}).enableRLS();

export const SCOPES = [
  "tasks:read",
  "tasks:write",
  "notes:read",
  "notes:write",
  "finance:read",
] as const;
export type Scope = (typeof SCOPES)[number];

export const apiTokens = pgTable("api_tokens", {
  id: text("id").primaryKey(),
  actorId: text("actor_id")
    .notNull()
    .references(() => actors.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  /** sha256 of the token; the raw token is shown once and never stored */
  tokenHash: text("token_hash").notNull().unique(),
  prefix: text("prefix").notNull(),
  scopes: text("scopes").array().$type<Scope[]>().notNull(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const activity = pgTable(
  "activity",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: text("actor_id").references(() => actors.id, { onDelete: "set null" }),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id").notNull(),
    action: text("action").notNull(),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("activity_entity_idx").on(t.entityType, t.entityId)],
).enableRLS();

export const links = pgTable(
  "links",
  {
    fromType: text("from_type").notNull(),
    fromId: text("from_id").notNull(),
    toType: text("to_type").notNull(),
    toId: text("to_id").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.fromType, t.fromId, t.toType, t.toId] }),
    index("links_to_idx").on(t.toType, t.toId),
  ],
).enableRLS();

// ---------------------------------------------------------------- tasks

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  color: text("color").notNull().default("#64748b"),
  archived: boolean("archived").notNull().default(false),
  ...timestamps,
}).enableRLS();

export const TICKET_STATUSES = [
  "inbox", // captured, not triaged
  "todo",
  "in_progress",
  "waiting", // blocked on someone/something else
  "review", // work delivered, needs the owner's review/approval
  "done",
  "cancelled",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** urgent = P1, high = P2, normal = P3, low = P4 */
export const PRIORITIES = ["urgent", "high", "normal", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const tickets = pgTable(
  "tickets",
  {
    id: text("id").primaryKey(),
    /** human-friendly sequential number: T-42 */
    number: serial("number").notNull().unique(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    /** optional "definition of done"; used as a grading rubric for agents that support it */
    acceptance: text("acceptance").notNull().default(""),
    status: text("status").$type<TicketStatus>().notNull().default("inbox"),
    priority: text("priority").$type<Priority>().notNull().default("normal"),
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    assigneeId: text("assignee_id").references(() => actors.id, { onDelete: "set null" }),
    createdById: text("created_by_id").references(() => actors.id, { onDelete: "set null" }),
    parentId: text("parent_id"),
    labels: text("labels").array().notNull().default([]),
    dueAt: timestamp("due_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("tickets_status_idx").on(t.status),
    index("tickets_assignee_idx").on(t.assigneeId),
  ],
).enableRLS();

export const COMMENT_KINDS = ["comment", "question", "result", "system"] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

export const comments = pgTable(
  "comments",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    authorId: text("author_id").references(() => actors.id, { onDelete: "set null" }),
    kind: text("kind").$type<CommentKind>().notNull().default("comment"),
    body: text("body").notNull(),
    runId: text("run_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("comments_ticket_idx").on(t.ticketId)],
).enableRLS();

export const deliverables = pgTable(
  "deliverables",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    runId: text("run_id"),
    createdById: text("created_by_id").references(() => actors.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    /** link to a doc, PR, file, email draft... */
    url: text("url"),
    /** or inline content (markdown) */
    content: text("content"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("deliverables_ticket_idx").on(t.ticketId)],
).enableRLS();

export const RUN_STATUSES = [
  "queued", // waiting to be pushed
  "dispatching", // claimed by a worker, push in progress
  "dispatched", // handed to the agent, not yet acknowledged
  "running", // agent is working
  "needs_input", // agent is blocked on the owner
  "succeeded",
  "failed",
  "cancelled",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];
export const TERMINAL_RUN_STATUSES: RunStatus[] = ["succeeded", "failed", "cancelled"];

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => tickets.id, { onDelete: "cascade" }),
    agentId: text("agent_id")
      .notNull()
      .references(() => actors.id, { onDelete: "cascade" }),
    adapter: text("adapter").$type<AdapterType>().notNull(),
    status: text("status").$type<RunStatus>().notNull().default("queued"),
    /** extra instructions for this specific run */
    instructions: text("instructions").notNull().default(""),
    /** id of the run on the provider side (e.g. Claude session id) */
    externalId: text("external_id"),
    externalUrl: text("external_url"),
    attempts: integer("attempts").notNull().default(0),
    nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
    lastError: text("last_error"),
    summary: text("summary"),
    createdById: text("created_by_id").references(() => actors.id, { onDelete: "set null" }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [
    index("agent_runs_status_idx").on(t.status, t.nextAttemptAt),
    index("agent_runs_ticket_idx").on(t.ticketId),
    index("agent_runs_external_idx").on(t.externalId),
  ],
).enableRLS();

// ---------------------------------------------------------------- notes

export const notes = pgTable("notes", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  tags: text("tags").array().notNull().default([]),
  pinned: boolean("pinned").notNull().default(false),
  createdById: text("created_by_id").references(() => actors.id, { onDelete: "set null" }),
  ...timestamps,
}).enableRLS();

// ---------------------------------------------------------------- types

export type Actor = typeof actors.$inferSelect;
export type Ticket = typeof tickets.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type Deliverable = typeof deliverables.$inferSelect;
export type AgentRun = typeof agentRuns.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type Project = typeof projects.$inferSelect;
