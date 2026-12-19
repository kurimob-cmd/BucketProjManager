// Drizzle schema for the bucket-based project management space.
//
// Model (from the design spec agreed with the user):
// - 1 day = 1 bucket = 6 working hours; all quantities in 0.5-bucket steps.
// - A bucket group is a deliverable container: the leader sets the frame
//   (total buckets) and the due date; tasks are broken down into it later.
// - A task carries volume and difficulty as separate fields, plus three
//   numbers: pre-estimate (leader), re-estimate (member, just before
//   starting), and actual. The bucket value is a human decision, never
//   computed from volume x difficulty.
// - Uncertain work is budget-capped (max 3 buckets) and tracked as LOE:
//   excluded from EVM progress, only budget consumption is recorded.
// - New tasks go through a leader approval request.

import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());

export const projects = sqliteTable("projects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const members = sqliteTable("members", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  role: text("role", { enum: ["leader", "member"] }).notNull(),
  // Login password hash (Bun.password), set by a leader from the member
  // management screen. Null = no password yet, the member cannot log in.
  // The hash is never returned to clients; getState exposes only a
  // hasPassword boolean.
  passwordHash: text("password_hash"),
  // Free-form skill tags the member holds, stored as a JSON array of
  // strings (e.g. ["React","SQL"]). Null = none recorded. Used only to
  // order the pull pool toward matching work; never to restrict choice.
  skills: text("skills"),
  createdAt: createdAt(),
});

// Server-side login sessions. The row id IS the session token (an
// unguessable random hex string) carried by the httpOnly `bpm_session`
// cookie. A session is valid until expiresAt (7 days after creation);
// expired rows are deleted lazily when presented.
export const sessions = sqliteTable("sessions", {
  id: text("id").primaryKey(),
  memberId: integer("member_id")
    .notNull()
    .references(() => members.id),
  createdAt: createdAt(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const bucketGroups = sqliteTable("bucket_groups", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  name: text("name").notNull(),
  // Optional free-text category (e.g. 詳細設計書): packs of a kind can be
  // grouped on the pack screen and rolled up in per-category EVM. The
  // category itself carries no frame, due date or gate semantics.
  category: text("category"),
  // Optional acceptance criteria for the deliverable: what must hold
  // for this pack to count as done. Free text, multi-line; null = unset.
  acceptanceCriteria: text("acceptance_criteria"),
  // The leader's rough frame: total buckets this deliverable should fit in.
  frame: real("frame").notNull(),
  // Due dates live on groups only, never on tasks. "YYYY-MM-DD" or null.
  dueDate: text("due_date"),
  // Continuity between packs: the pack that must finish before this one
  // can start (finish-to-start). Null = no predecessor, can start anytime.
  // Plain integer like tasks.parentTaskId (self-reference kept app-level).
  predecessorId: integer("predecessor_id"),
  createdAt: createdAt(),
});

export const tasks = sqliteTable("tasks", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  // Null group = sitting in the project pool, not yet broken into a group.
  groupId: integer("group_id").references(() => bucketGroups.id),
  title: text("title").notNull(),
  // Optional completion criteria: what must hold for this task to
  // count as done (the 0/100 EV rule needs a shared definition of
  // "done"). Free text, multi-line; null = unset.
  completionCriteria: text("completion_criteria"),
  // Free-form required-skill tags, JSON array of strings like
  // members.skills. Null = no particular skill required.
  requiredSkills: text("required_skills"),
  volume: text("volume", { enum: ["small", "medium", "large"] }).notNull(),
  difficulty: text("difficulty", { enum: ["low", "medium", "high"] })
    .notNull(),
  // Leader's baseline estimate in buckets (max 1). Null until estimated.
  preEstimate: real("pre_estimate"),
  // Member's re-estimate, set just before starting.
  reEstimate: real("re_estimate"),
  // Actual buckets spent, in 0.5 steps.
  actual: real("actual"),
  status: text("status", {
    enum: ["pool", "assigned", "done", "closed"],
  })
    .notNull()
    .default("pool"),
  assigneeId: integer("assignee_id").references(() => members.id),
  // The day bucket (member x date) this task was pulled into. "YYYY-MM-DD".
  plannedDate: text("planned_date"),
  // Date the task was finished or closed. "YYYY-MM-DD".
  completedDate: text("completed_date"),
  // Pool ordering set by the leader (lower = pull earlier).
  priority: integer("priority").notNull().default(100),
  // Chain link: an unfinished task closed for the day spawns a follow-up
  // task whose parentTaskId points back here.
  parentTaskId: integer("parent_task_id"),
  // Optional predecessor task inside the same pack (finish-to-start).
  // Lightweight: used only as a readiness signal (pullable vs waiting)
  // and for row ordering in the pack's lightning line — no critical
  // path, no automatic rescheduling.
  predecessorId: integer("predecessor_id"),
  // Waiting state: blocked on someone else (review / customer / other
  // team). waitingSince != null means waiting; waitingFor says on whom
  // (free text). Waiting consumes no bucket; the wait length is shown
  // and alerted after 3 days. Cleared when the task completes/closes.
  waitingFor: text("waiting_for"),
  waitingSince: text("waiting_since"), // "YYYY-MM-DD"
  // Interruption work: recorded after the fact with actuals only, no
  // estimate. Excluded from EVM (like LOE); surfaced via the monthly
  // interruption rate (interruption actuals / total actuals) instead.
  interruption: integer("interruption", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: createdAt(),
});

export const dayBuckets = sqliteTable("day_buckets", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  memberId: integer("member_id")
    .notNull()
    .references(() => members.id),
  date: text("date").notNull(), // "YYYY-MM-DD"
  // Normally 1; exception days are 0 or 0.5.
  capacity: real("capacity").notNull().default(1),
});

export const uncertainWorks = sqliteTable("uncertain_works", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  groupId: integer("group_id").references(() => bucketGroups.id),
  title: text("title").notNull(),
  // Budget cap in buckets (max 3 at creation; a leader may extend it,
  // each extension is recorded in uncertainEvents). Not an estimate.
  // The budget is never extended automatically: when consumption
  // reaches it, the team explicitly chooses to graduate the work to a
  // regular task, extend the budget, or quit.
  budget: real("budget").notNull(),
  consumed: real("consumed").notNull().default(0),
  assigneeId: integer("assignee_id").references(() => members.id),
  // "converted" = graduated to a regular task, "done" = quit/finished
  // without conversion. Both are terminal decisions recorded in
  // uncertainEvents; there is no direct status flip anymore.
  status: text("status", { enum: ["active", "converted", "done"] })
    .notNull()
    .default("active"),
  // One-line finding left at graduation (required) or quitting
  // (optional): what the investigation established. Null while active
  // (and for items closed before this column existed).
  finding: text("finding"),
  // The regular task created at graduation; the LOE <-> task link.
  // Plain integer like tasks.parentTaskId (kept app-level); cleared
  // when that task is deleted.
  convertedTaskId: integer("converted_task_id"),
  // Unspent budget handed back at graduation/quitting
  // (max(0, budget - consumed) at decision time). Null while active.
  returnedBudget: real("returned_budget"),
  createdAt: createdAt(),
});

// Append-only history of an uncertain work item's budget decisions:
// extensions (who added how much, and the budget afterwards),
// graduation and quitting (finding, returned budget, converted task).
// The tool only provides the trigger — when consumption reaches the
// budget the team chooses; nothing here extends a budget on its own.
// Items created before this table simply have no rows.
export const uncertainEvents = sqliteTable("uncertain_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  uncertainId: integer("uncertain_id")
    .notNull()
    .references(() => uncertainWorks.id),
  kind: text("kind", { enum: ["extended", "graduated", "quit"] }).notNull(),
  // extended: buckets added. graduated/quit: buckets returned.
  amount: real("amount"),
  // Budget after the event (extensions raise it; closing keeps it).
  budgetAfter: real("budget_after"),
  // Snapshot of the one-line finding for graduated/quit events.
  finding: text("finding"),
  // Task created by a graduation event.
  convertedTaskId: integer("converted_task_id"),
  actorId: integer("actor_id").references(() => members.id),
  createdAt: createdAt(),
});

export const approvalRequests = sqliteTable("approval_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  kind: text("kind", { enum: ["task", "uncertain"] }).notNull(),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  groupId: integer("group_id").references(() => bucketGroups.id),
  title: text("title").notNull(),
  // Proposed completion criteria for kind=task; carried onto the task
  // when the request is approved. Null for kind=uncertain / unset.
  completionCriteria: text("completion_criteria"),
  // Proposed required-skill tags for kind=task (JSON array); carried
  // onto the task when the request is approved.
  requiredSkills: text("required_skills"),
  volume: text("volume", { enum: ["small", "medium", "large"] }),
  difficulty: text("difficulty", { enum: ["low", "medium", "high"] }),
  // For kind=task: proposed pre-estimate. For kind=uncertain: proposed budget.
  buckets: real("buckets"),
  requestedById: integer("requested_by_id").references(() => members.id),
  status: text("status", { enum: ["pending", "approved", "rejected"] })
    .notNull()
    .default("pending"),
  createdAt: createdAt(),
});

// One row per submission round of an approval request. The request row
// holds the current round's content and status; rounds are the
// permanent, append-only history (application comment, decision,
// decision comment, who and when) and are never deleted. A rejected
// request that is resubmitted gains a new round; older rounds stay.
// Requests created before this table existed simply have no rounds and
// are treated as having empty history/comments.
export const approvalRounds = sqliteTable("approval_rounds", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  requestId: integer("request_id")
    .notNull()
    .references(() => approvalRequests.id),
  round: integer("round").notNull(),
  // Applicant's comment for this round (why the addition is needed).
  comment: text("comment"),
  submittedById: integer("submitted_by_id").references(() => members.id),
  submittedAt: integer("submitted_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  // Null while the round is waiting for a decision.
  decision: text("decision", { enum: ["approved", "rejected"] }),
  decisionComment: text("decision_comment"),
  decidedById: integer("decided_by_id").references(() => members.id),
  decidedAt: integer("decided_at", { mode: "timestamp_ms" }),
});

// Append-only history of a pack's frame (total-bucket baseline)
// changes: old -> new, who, when, a reason kind and a reason comment.
// The kind separates scope growth (the deliverable itself grew — the
// baseline legitimately moves) from estimate overrun (the same scope
// costs more than estimated — a signal, not a scope change) and other.
// Both kind and comment are required for new changes (enforced in
// updateGroup); rows recorded before the kind existed have it null.
// Lets the team trace how the EVM baseline moved. Packs created before
// this table (or never changed) simply have no rows — their current
// frame is the initial value.
export const packFrameChanges = sqliteTable("pack_frame_changes", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  groupId: integer("group_id")
    .notNull()
    .references(() => bucketGroups.id),
  oldFrame: real("old_frame").notNull(),
  newFrame: real("new_frame").notNull(),
  changedById: integer("changed_by_id").references(() => members.id),
  reasonKind: text("reason_kind", {
    enum: ["scope", "overrun", "other"],
  }),
  comment: text("comment"),
  createdAt: createdAt(),
});

// Explicit working-calendar overrides, one row per date. Dates without
// a row follow the default rule (Saturday/Sunday are non-working).
// kind "holiday" = 祝日, "dayoff" = arbitrary non-working day,
// "working" = override that makes a default non-working day a working
// day. Used ONLY for coloring dates and for skipping non-working days
// in automatic date calculations — never to forbid buckets/tasks on a
// day or to force a day's capacity to 0.
export const calendarDays = sqliteTable("calendar_days", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  date: text("date").notNull(), // "YYYY-MM-DD"
  kind: text("kind", { enum: ["holiday", "dayoff", "working"] }).notNull(),
});

// Rework: work that came back after a task was completed (review
// bounce, defect found later, acceptance failure...). Recorded after
// the fact against the ORIGINAL task, with the reason and the actual
// buckets the rework took — like interruption work, there is no
// estimate. Judgment (same as interruption / LOE): rework is EXCLUDED
// from EVM. Rationale: the original task already earned its EV under
// the 0/100 rule; folding rework into AC would silently rewrite CPI
// for work whose estimate never covered the bounce, and re-opening EV
// would break the 0/100 rule. Instead the cost is surfaced as a rate —
// rework actuals / total actuals, per project and per pack — so a
// rising bounce cost is visible as its own signal (quality of the
// definition of done) rather than smeared into estimate accuracy.
// projectId/groupId are snapshotted from the original task at record
// time so pack/project rates stay stable if the task later moves.
export const reworkRecords = sqliteTable("rework_records", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  taskId: integer("task_id")
    .notNull()
    .references(() => tasks.id),
  projectId: integer("project_id")
    .notNull()
    .references(() => projects.id),
  groupId: integer("group_id").references(() => bucketGroups.id),
  // Why the work came back (required, free text).
  reason: text("reason").notNull(),
  // Actual buckets the rework took, in 0.5 steps.
  actual: real("actual").notNull(),
  date: text("date").notNull(), // "YYYY-MM-DD" the rework was done
  memberId: integer("member_id").references(() => members.id),
  createdAt: createdAt(),
});
