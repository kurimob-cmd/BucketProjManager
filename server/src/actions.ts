// Actions for the bucket-based project management space.
//
// One read action (getState) returns the whole model; the client derives
// EVM, lightning-line series, alerts and accuracy trends from it. Writes
// are small, single-purpose actions. All bucket quantities are validated
// as 0.5-step values on the server.

import { z } from "zod";
import {
  defineAction,
  type ActionContext,
  type ActionsModule,
  type Lang,
} from "./runtime";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

const halfStep = (min: number, max: number) =>
  z
    .number()
    .min(min)
    .max(max)
    .refine((v) => Math.abs(v * 2 - Math.round(v * 2)) < 1e-9, {
      message: "0.5バケット刻みで入力してください",
    });

const dateStr = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "日付は YYYY-MM-DD 形式です");

const volumeEnum = z.enum(["small", "medium", "large"]);
const difficultyEnum = z.enum(["low", "medium", "high"]);

// Pack category label: free text, trimmed; empty means "no category".
const categoryStr = z.string().trim().max(50).nullable().optional();

// Acceptance / completion criteria: optional multi-line free text.
// Stored trimmed; empty means "unset" (null), like category.
const criteriaStr = z.string().max(2000).nullable().optional();

/** Normalizes a criteria argument: whitespace-only becomes null. */
function normalizeCriteria(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

// Skill tags: free-form labels (member-held skills / task-required
// skills). Clients send them as a string array; storage is a JSON
// array in a TEXT column. Matching is case-insensitive, display keeps
// the first-seen casing. Tags never restrict who may pull a task —
// they only order the pool toward matching work.
const skillsArg = z
  .array(z.string().trim().min(1).max(30))
  .max(10)
  .nullable()
  .optional();

/** Normalizes skill tags: trim, drop empties, dedupe (case-insensitive). */
function normalizeSkills(
  value: string[] | null | undefined,
): string[] {
  if (!value) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of value) {
    const tag = raw.trim();
    if (tag === "") continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

/** Skills for storage: JSON array text, or null when empty. */
function skillsToDb(value: string[] | null | undefined): string | null {
  const tags = normalizeSkills(value);
  return tags.length > 0 ? JSON.stringify(tags) : null;
}

/** Skills from storage: tolerant parse (legacy null / bad JSON = []). */
function skillsFromDb(value: string | null): string[] {
  if (value == null) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? normalizeSkills(parsed.filter((x): x is string => typeof x === "string"))
      : [];
  } catch {
    return [];
  }
}

// Why a pack frame changed: scope growth (deliverable grew) vs
// estimate overrun (same scope, costs more) vs other. Required,
// together with a comment, whenever the frame actually changes.
const frameReasonKindEnum = z.enum(["scope", "overrun", "other"]);

/** Normalizes a category argument: whitespace-only becomes null. */
function normalizeCategory(value: string | null | undefined): string | null {
  if (value == null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

// User-facing business error messages, localized by the language the
// client sends with each request (ctx.lang). Internal invariant errors
// ("insert returned no rows" etc.) stay English-only developer text.
const ERR = {
  predTaskNotFound: {
    ja: "先行タスクが見つかりません",
    en: "Predecessor task not found",
  },
  predTaskSamePack: {
    ja: "先行タスクは同じパック内から選んでください",
    en: "Choose the predecessor task from within the same pack",
  },
  predTaskSelf: {
    ja: "自分自身を先行タスクにはできません",
    en: "A task cannot be its own predecessor",
  },
  predTaskCycle: {
    ja: "依存が循環するため、この先行タスクは設定できません",
    en: "This predecessor task would create a circular dependency",
  },
  predPackNotFound: {
    ja: "先行パックが見つかりません",
    en: "Predecessor pack not found",
  },
  predPackSameProject: {
    ja: "先行パックは同じプロジェクト内から選んでください",
    en: "Choose the predecessor pack from within the same project",
  },
  predPackSelf: {
    ja: "自分自身を先行パックにはできません",
    en: "A pack cannot be its own predecessor",
  },
  predPackCycle: {
    ja: "依存が循環するため、この先行パックは設定できません",
    en: "This predecessor pack would create a circular dependency",
  },
  packNotFound: { ja: "対象パックが見つかりません", en: "Target pack not found" },
  taskNotFound: { ja: "対象タスクが見つかりません", en: "Target task not found" },
  approvalNotFound: { ja: "申請が見つかりません", en: "Request not found" },
  approvalAlreadyResolved: {
    ja: "この申請はすでに処理済みです",
    en: "This request has already been processed",
  },
  resubmitOnlyRejected: {
    ja: "再申請できるのは否決された申請だけです",
    en: "Only a rejected request can be resubmitted",
  },
  leaderOnly: {
    ja: "この操作はリーダーのみ可能です",
    en: "Only a leader can do this",
  },
  notSelf: {
    ja: "自分自身の分だけが操作できます",
    en: "You can only do this for yourself",
  },
  notAssignee: {
    ja: "担当者本人だけが操作できます",
    en: "Only the assignee can do this",
  },
  notRequester: {
    ja: "申請者本人だけが操作できます",
    en: "Only the requester can do this",
  },
  memberNotFound: { ja: "対象メンバーが見つかりません", en: "Target member not found" },
  uncertainNotFound: {
    ja: "対象の不確実作業が見つかりません",
    en: "Target uncertain work item not found",
  },
  uncertainNotActive: {
    ja: "この不確実作業はすでに終了しています（卒業／やめる済み）",
    en: "This uncertain work item is already closed (graduated or quit)",
  },
  findingRequired: {
    ja: "卒業には調査結果を1行残してください",
    en: "Please leave a one-line finding to graduate",
  },
  pullWaiting: {
    ja: "待ち中のタスクは引けません。待ちを解除してから引いてください",
    en: "A waiting task cannot be pulled. Clear the wait first",
  },
  frameReasonRequired: {
    ja: "枠を変更する場合は、理由区分（スコープ増／見積もり超過／その他）とコメントが必須です",
    en: "Changing the frame requires a reason kind (scope growth / estimate overrun / other) and a comment",
  },
  reworkTaskNotDone: {
    ja: "手戻りは完了したタスクに対して記録してください",
    en: "Rework can only be recorded against a completed task",
  },
  pullPredWaiting: {
    ja: "先行タスクが未完了のため、まだ引けません",
    en: "The predecessor task is not finished yet, so this cannot be pulled",
  },
} as const;

type ErrKey = keyof typeof ERR;

function emsg(lang: Lang, key: ErrKey): string {
  return ERR[key][lang];
}

/* ---------- authorization ----------
 * index.ts guarantees a logged-in user (or the initial-setup virtual
 * leader) before any action runs. Leaders may do everything; members
 * are scoped to their own work. */
function requireLeader(ctx: ActionContext): void {
  if (ctx.user?.role !== "leader") {
    throw new Error(emsg(ctx.lang, "leaderOnly"));
  }
}

/** For memberId-carrying actions: members only for themselves. */
function requireSelfOrLeader(ctx: ActionContext, memberId: number): void {
  if (ctx.user?.role === "leader") return;
  if (ctx.user?.id !== memberId) {
    throw new Error(emsg(ctx.lang, "notSelf"));
  }
}

/** Loads a task and, for members, requires that they are its assignee. */
async function requireTaskScope(
  ctx: ActionContext,
  db: ReturnType<ActionContext["db"]>,
  taskId: number,
): Promise<void> {
  if (ctx.user?.role === "leader") return;
  const [task] = await db
    .select({ assigneeId: schema.tasks.assigneeId })
    .from(schema.tasks)
    .where(eq(schema.tasks.id, taskId));
  if (!task) throw new Error(emsg(ctx.lang, "taskNotFound"));
  if (task.assigneeId !== ctx.user?.id) {
    throw new Error(emsg(ctx.lang, "notAssignee"));
  }
}

type UncertainRow = typeof schema.uncertainWorks.$inferSelect;

/** Loads an uncertain work item, or throws uncertainNotFound. */
async function loadUncertain(
  ctx: ActionContext,
  db: ReturnType<ActionContext["db"]>,
  id: number,
): Promise<UncertainRow> {
  const [item] = await db
    .select()
    .from(schema.uncertainWorks)
    .where(eq(schema.uncertainWorks.id, id));
  if (!item) throw new Error(emsg(ctx.lang, "uncertainNotFound"));
  return item;
}

/**
 * Scope for uncertain-work decisions (graduate / quit): leaders may
 * decide any item; members only items assigned to themselves.
 * Extending a budget is leader-only (like a pack frame change) and
 * uses requireLeader instead.
 */
function requireUncertainScope(ctx: ActionContext, item: UncertainRow): void {
  if (ctx.user?.role === "leader") return;
  if (item.assigneeId !== ctx.user?.id) {
    throw new Error(emsg(ctx.lang, "notAssignee"));
  }
}

/** Decisions only apply while the item is still active. */
function requireUncertainActive(ctx: ActionContext, item: UncertainRow): void {
  if (item.status !== "active") {
    throw new Error(emsg(ctx.lang, "uncertainNotActive"));
  }
}

/**
 * Who made a budget decision, for the history: the client-provided
 * actor when given (validated to exist), otherwise the logged-in
 * user. The bootstrap virtual leader (id 0) records null.
 */
async function resolveActorId(
  ctx: ActionContext,
  db: ReturnType<ActionContext["db"]>,
  actorId: number | null | undefined,
): Promise<number | null> {
  if (actorId != null) {
    const [member] = await db
      .select({ id: schema.members.id })
      .from(schema.members)
      .where(eq(schema.members.id, actorId));
    if (!member) throw new Error(emsg(ctx.lang, "memberNotFound"));
    return actorId;
  }
  return ctx.user != null && ctx.user.id > 0 ? ctx.user.id : null;
}

/** One-line finding: trimmed, inner newlines collapsed to spaces. */
function normalizeFinding(value: string | null | undefined): string | null {
  if (value == null) return null;
  const oneLine = value.replace(/\s*\n\s*/g, " ").trim();
  return oneLine === "" ? null : oneLine;
}

const findingStr = z.string().max(200).nullable().optional();
const actorIdArg = z.number().int().positive().nullable().optional();

const projectShape = z.object({
  id: z.number(),
  name: z.string(),
  createdAt: z.string(),
});
const memberShape = z.object({
  id: z.number(),
  name: z.string(),
  role: z.enum(["leader", "member"]),
  // The password hash itself is never exposed; only whether one is set.
  hasPassword: z.boolean(),
  skills: z.array(z.string()),
  createdAt: z.string(),
});
const groupShape = z.object({
  id: z.number(),
  projectId: z.number(),
  name: z.string(),
  category: z.string().nullable(),
  acceptanceCriteria: z.string().nullable(),
  frame: z.number(),
  dueDate: z.string().nullable(),
  predecessorId: z.number().nullable(),
  createdAt: z.string(),
});
const taskShape = z.object({
  id: z.number(),
  projectId: z.number(),
  groupId: z.number().nullable(),
  title: z.string(),
  completionCriteria: z.string().nullable(),
  requiredSkills: z.array(z.string()),
  volume: volumeEnum,
  difficulty: difficultyEnum,
  preEstimate: z.number().nullable(),
  reEstimate: z.number().nullable(),
  actual: z.number().nullable(),
  status: z.enum(["pool", "assigned", "done", "closed"]),
  assigneeId: z.number().nullable(),
  plannedDate: z.string().nullable(),
  completedDate: z.string().nullable(),
  priority: z.number(),
  parentTaskId: z.number().nullable(),
  predecessorId: z.number().nullable(),
  waitingFor: z.string().nullable(),
  waitingSince: z.string().nullable(),
  interruption: z.boolean(),
  createdAt: z.string(),
});
const dayBucketShape = z.object({
  id: z.number(),
  memberId: z.number(),
  date: z.string(),
  capacity: z.number(),
});
const uncertainShape = z.object({
  id: z.number(),
  projectId: z.number(),
  groupId: z.number().nullable(),
  title: z.string(),
  budget: z.number(),
  consumed: z.number(),
  assigneeId: z.number().nullable(),
  status: z.enum(["active", "converted", "done"]),
  finding: z.string().nullable(),
  convertedTaskId: z.number().nullable(),
  returnedBudget: z.number().nullable(),
  createdAt: z.string(),
});
const uncertainEventShape = z.object({
  id: z.number(),
  uncertainId: z.number(),
  kind: z.enum(["extended", "graduated", "quit"]),
  amount: z.number().nullable(),
  budgetAfter: z.number().nullable(),
  finding: z.string().nullable(),
  convertedTaskId: z.number().nullable(),
  actorId: z.number().nullable(),
  createdAt: z.string(),
});
const approvalShape = z.object({
  id: z.number(),
  kind: z.enum(["task", "uncertain"]),
  projectId: z.number(),
  groupId: z.number().nullable(),
  title: z.string(),
  completionCriteria: z.string().nullable(),
  requiredSkills: z.array(z.string()),
  volume: volumeEnum.nullable(),
  difficulty: difficultyEnum.nullable(),
  buckets: z.number().nullable(),
  requestedById: z.number().nullable(),
  status: z.enum(["pending", "approved", "rejected"]),
  createdAt: z.string(),
});
const frameChangeShape = z.object({
  id: z.number(),
  groupId: z.number(),
  oldFrame: z.number(),
  newFrame: z.number(),
  changedById: z.number().nullable(),
  // Null on rows recorded before reason kinds existed.
  reasonKind: frameReasonKindEnum.nullable(),
  comment: z.string().nullable(),
  createdAt: z.string(),
});
const reworkShape = z.object({
  id: z.number(),
  taskId: z.number(),
  projectId: z.number(),
  groupId: z.number().nullable(),
  reason: z.string(),
  actual: z.number(),
  date: z.string(),
  memberId: z.number().nullable(),
  createdAt: z.string(),
});
const calendarDayShape = z.object({
  id: z.number(),
  date: z.string(),
  kind: z.enum(["holiday", "dayoff", "working"]),
});
const approvalRoundShape = z.object({
  id: z.number(),
  requestId: z.number(),
  round: z.number(),
  comment: z.string().nullable(),
  submittedById: z.number().nullable(),
  submittedAt: z.string(),
  decision: z.enum(["approved", "rejected"]).nullable(),
  decisionComment: z.string().nullable(),
  decidedById: z.number().nullable(),
  decidedAt: z.string().nullable(),
});

type GroupRow = typeof schema.bucketGroups.$inferSelect;
type TaskRow = typeof schema.tasks.$inferSelect;

/**
 * Validates a task predecessor (finish-to-start, lightweight): the
 * predecessor must be another task in the same pack (same group; pool
 * tasks pair with pool tasks of the same project), and following the
 * chain from it must never lead back to the task itself (no cycles).
 * The dependency is only a readiness signal and an ordering hint —
 * nothing is rescheduled from it.
 */
function checkTaskPredecessor(
  lang: Lang,
  tasks: TaskRow[],
  taskId: number | null,
  projectId: number,
  groupId: number | null,
  predecessorId: number,
): void {
  const pred = tasks.find((t) => t.id === predecessorId);
  if (!pred) throw new Error(emsg(lang, "predTaskNotFound"));
  if (pred.projectId !== projectId || (pred.groupId ?? null) !== groupId) {
    throw new Error(emsg(lang, "predTaskSamePack"));
  }
  if (taskId != null) {
    if (predecessorId === taskId) {
      throw new Error(emsg(lang, "predTaskSelf"));
    }
    const byId = new Map(tasks.map((t) => [t.id, t]));
    const seen = new Set<number>();
    let cur: number | null = predecessorId;
    while (cur != null && !seen.has(cur)) {
      if (cur === taskId) {
        throw new Error(emsg(lang, "predTaskCycle"));
      }
      seen.add(cur);
      cur = byId.get(cur)?.predecessorId ?? null;
    }
  }
}

/**
 * Validates a pack predecessor (finish-to-start dependency): the
 * predecessor must be another pack in the same project, and following
 * the chain from it must never lead back to the pack itself (no cycles).
 */
function checkPredecessor(
  lang: Lang,
  groups: GroupRow[],
  groupId: number | null,
  projectId: number,
  predecessorId: number,
): void {
  const pred = groups.find((g) => g.id === predecessorId);
  if (!pred) throw new Error(emsg(lang, "predPackNotFound"));
  if (pred.projectId !== projectId) {
    throw new Error(emsg(lang, "predPackSameProject"));
  }
  if (groupId != null) {
    if (predecessorId === groupId) {
      throw new Error(emsg(lang, "predPackSelf"));
    }
    const byId = new Map(groups.map((g) => [g.id, g]));
    const seen = new Set<number>();
    let cur: number | null = predecessorId;
    while (cur != null && !seen.has(cur)) {
      if (cur === groupId) {
        throw new Error(emsg(lang, "predPackCycle"));
      }
      seen.add(cur);
      cur = byId.get(cur)?.predecessorId ?? null;
    }
  }
}

const okResponse = z.object({ ok: z.literal(true) });
const idResponse = z.object({ id: z.number() });

export const Actions = {
  getState: defineAction({
    description:
      "Returns the full bucket-model state: projects, members, groups, tasks, day buckets, uncertain works, approval requests and their history rounds.",
    request: z.object({}),
    response: z.object({
      projects: z.array(projectShape),
      members: z.array(memberShape),
      groups: z.array(groupShape),
      tasks: z.array(taskShape),
      dayBuckets: z.array(dayBucketShape),
      uncertainWorks: z.array(uncertainShape),
      uncertainEvents: z.array(uncertainEventShape),
      approvals: z.array(approvalShape),
      approvalRounds: z.array(approvalRoundShape),
      frameChanges: z.array(frameChangeShape),
      reworkRecords: z.array(reworkShape),
      calendarDays: z.array(calendarDayShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [
        projects,
        members,
        groups,
        tasks,
        dayBuckets,
        uncertainWorks,
        uncertainEvents,
        approvals,
        approvalRounds,
        frameChanges,
        reworkRecords,
        calendarDays,
      ] = await Promise.all([
        db.select().from(schema.projects).orderBy(asc(schema.projects.id)),
        db.select().from(schema.members).orderBy(asc(schema.members.id)),
        db.select().from(schema.bucketGroups).orderBy(asc(schema.bucketGroups.id)),
        db.select().from(schema.tasks).orderBy(asc(schema.tasks.id)),
        db.select().from(schema.dayBuckets).orderBy(asc(schema.dayBuckets.id)),
        db.select().from(schema.uncertainWorks).orderBy(asc(schema.uncertainWorks.id)),
        db.select().from(schema.uncertainEvents).orderBy(asc(schema.uncertainEvents.id)),
        db.select().from(schema.approvalRequests).orderBy(asc(schema.approvalRequests.id)),
        db.select().from(schema.approvalRounds).orderBy(asc(schema.approvalRounds.id)),
        db.select().from(schema.packFrameChanges).orderBy(asc(schema.packFrameChanges.id)),
        db.select().from(schema.reworkRecords).orderBy(asc(schema.reworkRecords.id)),
        db.select().from(schema.calendarDays).orderBy(asc(schema.calendarDays.date)),
      ]);
      return {
        projects: projects.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        members: members.map((r) => ({
          id: r.id,
          name: r.name,
          role: r.role,
          hasPassword: r.passwordHash != null,
          skills: skillsFromDb(r.skills),
          createdAt: r.createdAt.toISOString(),
        })),
        groups: groups.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
        tasks: tasks.map((r) => ({
          ...r,
          requiredSkills: skillsFromDb(r.requiredSkills),
          createdAt: r.createdAt.toISOString(),
        })),
        dayBuckets,
        uncertainWorks: uncertainWorks.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        uncertainEvents: uncertainEvents.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        approvals: approvals.map((r) => ({
          ...r,
          requiredSkills: skillsFromDb(r.requiredSkills),
          createdAt: r.createdAt.toISOString(),
        })),
        approvalRounds: approvalRounds.map((r) => ({
          ...r,
          submittedAt: r.submittedAt.toISOString(),
          decidedAt: r.decidedAt ? r.decidedAt.toISOString() : null,
        })),
        frameChanges: frameChanges.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        reworkRecords: reworkRecords.map((r) => ({
          ...r,
          createdAt: r.createdAt.toISOString(),
        })),
        calendarDays,
      };
    },
  }),

  createProject: defineAction({
    description: "Creates a project with the given name.",
    request: z.object({ name: z.string().trim().min(1).max(80) }),
    response: idResponse,
    async handler(ctx, args) {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.projects)
        .values({ name: args.name })
        .returning({ id: schema.projects.id });
      if (!row) throw new Error("createProject: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteProject: defineAction({
    description: "Deletes a project and everything that belongs to it.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const reqs = await db
        .select({ id: schema.approvalRequests.id })
        .from(schema.approvalRequests)
        .where(eq(schema.approvalRequests.projectId, args.id));
      for (const r of reqs) {
        await db.delete(schema.approvalRounds).where(eq(schema.approvalRounds.requestId, r.id));
      }
      await db.delete(schema.approvalRequests).where(eq(schema.approvalRequests.projectId, args.id));
      const projUncertain = await db
        .select({ id: schema.uncertainWorks.id })
        .from(schema.uncertainWorks)
        .where(eq(schema.uncertainWorks.projectId, args.id));
      for (const u of projUncertain) {
        await db
          .delete(schema.uncertainEvents)
          .where(eq(schema.uncertainEvents.uncertainId, u.id));
      }
      await db.delete(schema.uncertainWorks).where(eq(schema.uncertainWorks.projectId, args.id));
      await db.delete(schema.reworkRecords).where(eq(schema.reworkRecords.projectId, args.id));
      await db.delete(schema.tasks).where(eq(schema.tasks.projectId, args.id));
      const projGroups = await db
        .select({ id: schema.bucketGroups.id })
        .from(schema.bucketGroups)
        .where(eq(schema.bucketGroups.projectId, args.id));
      for (const g of projGroups) {
        await db
          .delete(schema.packFrameChanges)
          .where(eq(schema.packFrameChanges.groupId, g.id));
      }
      await db.delete(schema.bucketGroups).where(eq(schema.bucketGroups.projectId, args.id));
      await db.delete(schema.projects).where(eq(schema.projects.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createMember: defineAction({
    description:
      "Adds a person (leader or member) to the roster, with optional free-form skill tags.",
    request: z.object({
      name: z.string().trim().min(1).max(40),
      role: z.enum(["leader", "member"]),
      skills: skillsArg,
    }),
    response: idResponse,
    async handler(ctx, args) {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.members)
        .values({ name: args.name, role: args.role, skills: skillsToDb(args.skills) })
        .returning({ id: schema.members.id });
      if (!row) throw new Error("createMember: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateMember: defineAction({
    description:
      "Edits a person's name, role or skill tags (leader only). Passwords are separate (setMemberPassword).",
    request: z.object({
      id: z.number().int().positive(),
      name: z.string().trim().min(1).max(40).optional(),
      role: z.enum(["leader", "member"]).optional(),
      skills: skillsArg,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [member] = await db
        .select({ id: schema.members.id })
        .from(schema.members)
        .where(eq(schema.members.id, args.id));
      if (!member) throw new Error(emsg(ctx.lang, "memberNotFound"));
      const patch: Record<string, unknown> = {};
      if (args.name !== undefined) patch.name = args.name;
      if (args.role !== undefined) patch.role = args.role;
      if (args.skills !== undefined) patch.skills = skillsToDb(args.skills);
      if (Object.keys(patch).length > 0) {
        await db.update(schema.members).set(patch).where(eq(schema.members.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMember: defineAction({
    description: "Removes a person from the roster and clears their assignments.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.tasks)
        .set({ assigneeId: null })
        .where(eq(schema.tasks.assigneeId, args.id));
      await db
        .update(schema.uncertainWorks)
        .set({ assigneeId: null })
        .where(eq(schema.uncertainWorks.assigneeId, args.id));
      await db
        .update(schema.reworkRecords)
        .set({ memberId: null })
        .where(eq(schema.reworkRecords.memberId, args.id));
      await db.delete(schema.dayBuckets).where(eq(schema.dayBuckets.memberId, args.id));
      // Deleting a person also ends their login sessions.
      await db.delete(schema.sessions).where(eq(schema.sessions.memberId, args.id));
      await db.delete(schema.members).where(eq(schema.members.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setMemberPassword: defineAction({
    description:
      "Sets or resets a member's login password (leader only; also how a member's first password and a forgotten password are issued). Only the Bun.password hash is stored.",
    request: z.object({
      memberId: z.number().int().positive(),
      password: z
        .string()
        .min(6, "パスワードは6文字以上で入力してください")
        .max(200),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [member] = await db
        .select({ id: schema.members.id })
        .from(schema.members)
        .where(eq(schema.members.id, args.memberId));
      if (!member) throw new Error(emsg(ctx.lang, "memberNotFound"));
      const passwordHash = await Bun.password.hash(args.password);
      await db
        .update(schema.members)
        .set({ passwordHash })
        .where(eq(schema.members.id, args.memberId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createGroup: defineAction({
    description:
      "Creates a bucket group (deliverable container) with the leader's frame, due date, an optional category label and an optional predecessor pack (finish-to-start).",
    request: z.object({
      projectId: z.number().int().positive(),
      name: z.string().trim().min(1).max(80),
      category: categoryStr,
      acceptanceCriteria: criteriaStr,
      frame: halfStep(0.5, 100),
      dueDate: dateStr.nullable().optional(),
      predecessorId: z.number().int().positive().nullable().optional(),
    }),
    response: idResponse,
    async handler(ctx, args) {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      if (args.predecessorId != null) {
        const groups = await db.select().from(schema.bucketGroups);
        checkPredecessor(ctx.lang, groups, null, args.projectId, args.predecessorId);
      }
      const [row] = await db
        .insert(schema.bucketGroups)
        .values({
          projectId: args.projectId,
          name: args.name,
          category: normalizeCategory(args.category),
          acceptanceCriteria: normalizeCriteria(args.acceptanceCriteria),
          frame: args.frame,
          dueDate: args.dueDate ?? null,
          predecessorId: args.predecessorId ?? null,
        })
        .returning({ id: schema.bucketGroups.id });
      if (!row) throw new Error("createGroup: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateGroup: defineAction({
    description:
      "Edits a bucket group's name, category, frame, due date or predecessor pack (validated against cycles). When the frame changes, a reason kind (scope growth / estimate overrun / other) and a reason comment are both required, and the change is appended to the pack's frame-change history with the changer — separating scope changes from estimate overruns.",
    request: z.object({
      id: z.number().int().positive(),
      name: z.string().trim().min(1).max(80).optional(),
      category: categoryStr,
      acceptanceCriteria: criteriaStr,
      frame: halfStep(0.5, 100).optional(),
      dueDate: dateStr.nullable().optional(),
      predecessorId: z.number().int().positive().nullable().optional(),
      changedById: z.number().int().positive().nullable().optional(),
      frameReasonKind: frameReasonKindEnum.nullable().optional(),
      frameComment: z.string().trim().max(300).nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [before] = await db
        .select()
        .from(schema.bucketGroups)
        .where(eq(schema.bucketGroups.id, args.id));
      if (!before) throw new Error(emsg(ctx.lang, "packNotFound"));
      const frameChanging = args.frame !== undefined && args.frame !== before.frame;
      if (
        frameChanging &&
        (args.frameReasonKind == null || (args.frameComment ?? "").trim() === "")
      ) {
        throw new Error(emsg(ctx.lang, "frameReasonRequired"));
      }
      const patch: Partial<{
        name: string;
        category: string | null;
        acceptanceCriteria: string | null;
        frame: number;
        dueDate: string | null;
        predecessorId: number | null;
      }> = {};
      if (args.name !== undefined) patch.name = args.name;
      if (args.category !== undefined) patch.category = normalizeCategory(args.category);
      if (args.acceptanceCriteria !== undefined)
        patch.acceptanceCriteria = normalizeCriteria(args.acceptanceCriteria);
      if (args.frame !== undefined) patch.frame = args.frame;
      if (args.dueDate !== undefined) patch.dueDate = args.dueDate;
      if (args.predecessorId !== undefined) {
        if (args.predecessorId != null) {
          const groups = await db.select().from(schema.bucketGroups);
          checkPredecessor(ctx.lang, groups, args.id, before.projectId, args.predecessorId);
        }
        patch.predecessorId = args.predecessorId;
      }
      if (Object.keys(patch).length > 0) {
        await db.update(schema.bucketGroups).set(patch).where(eq(schema.bucketGroups.id, args.id));
      }
      if (frameChanging && args.frame !== undefined) {
        await db.insert(schema.packFrameChanges).values({
          groupId: args.id,
          oldFrame: before.frame,
          newFrame: args.frame,
          changedById: args.changedById ?? null,
          reasonKind: args.frameReasonKind ?? null,
          comment: (args.frameComment ?? "").trim() || null,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteGroup: defineAction({
    description:
      "Deletes a bucket group; its tasks fall back to the project pool and packs that depended on it lose their predecessor.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      await db.update(schema.tasks).set({ groupId: null }).where(eq(schema.tasks.groupId, args.id));
      await db
        .update(schema.uncertainWorks)
        .set({ groupId: null })
        .where(eq(schema.uncertainWorks.groupId, args.id));
      await db
        .update(schema.bucketGroups)
        .set({ predecessorId: null })
        .where(eq(schema.bucketGroups.predecessorId, args.id));
      await db
        .update(schema.reworkRecords)
        .set({ groupId: null })
        .where(eq(schema.reworkRecords.groupId, args.id));
      await db
        .delete(schema.packFrameChanges)
        .where(eq(schema.packFrameChanges.groupId, args.id));
      await db.delete(schema.bucketGroups).where(eq(schema.bucketGroups.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createTask: defineAction({
    description:
      "Creates a task directly (leader path): into a group or the project pool, with volume, difficulty, the leader's pre-estimate and an optional predecessor task in the same pack.",
    request: z.object({
      projectId: z.number().int().positive(),
      groupId: z.number().int().positive().nullable().optional(),
      title: z.string().trim().min(1).max(120),
      completionCriteria: criteriaStr,
      requiredSkills: skillsArg,
      volume: volumeEnum,
      difficulty: difficultyEnum,
      preEstimate: halfStep(0.5, 1).nullable().optional(),
      priority: z.number().int().min(1).max(999).optional(),
      predecessorId: z.number().int().positive().nullable().optional(),
    }),
    response: idResponse,
    async handler(ctx, args) {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      if (args.predecessorId != null) {
        const tasks = await db.select().from(schema.tasks);
        checkTaskPredecessor(
          ctx.lang,
          tasks,
          null,
          args.projectId,
          args.groupId ?? null,
          args.predecessorId,
        );
      }
      const [row] = await db
        .insert(schema.tasks)
        .values({
          projectId: args.projectId,
          groupId: args.groupId ?? null,
          title: args.title,
          completionCriteria: normalizeCriteria(args.completionCriteria),
          requiredSkills: skillsToDb(args.requiredSkills),
          volume: args.volume,
          difficulty: args.difficulty,
          preEstimate: args.preEstimate ?? null,
          priority: args.priority ?? 100,
          predecessorId: args.predecessorId ?? null,
          status: "pool",
        })
        .returning({ id: schema.tasks.id });
      if (!row) throw new Error("createTask: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateTask: defineAction({
    description:
      "Edits a task's title, volume, difficulty, pre-estimate, priority, group or predecessor task (validated against cycles). Moving a task to another pack clears a predecessor that no longer belongs to the same pack.",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(120).optional(),
      completionCriteria: criteriaStr,
      requiredSkills: skillsArg,
      volume: volumeEnum.optional(),
      difficulty: difficultyEnum.optional(),
      preEstimate: halfStep(0.5, 1).nullable().optional(),
      priority: z.number().int().min(1).max(999).optional(),
      groupId: z.number().int().positive().nullable().optional(),
      predecessorId: z.number().int().positive().nullable().optional(),
      waitingFor: z.string().trim().max(120).nullable().optional(),
      waitingSince: dateStr.nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const patch: Record<string, unknown> = {};
      if (args.title !== undefined) patch.title = args.title;
      if (args.completionCriteria !== undefined)
        patch.completionCriteria = normalizeCriteria(args.completionCriteria);
      if (args.requiredSkills !== undefined)
        patch.requiredSkills = skillsToDb(args.requiredSkills);
      if (args.volume !== undefined) patch.volume = args.volume;
      if (args.difficulty !== undefined) patch.difficulty = args.difficulty;
      if (args.preEstimate !== undefined) patch.preEstimate = args.preEstimate;
      if (args.priority !== undefined) patch.priority = args.priority;
      if (args.waitingFor !== undefined)
        patch.waitingFor = normalizeCriteria(args.waitingFor);
      if (args.waitingSince !== undefined) patch.waitingSince = args.waitingSince;
      if (args.groupId !== undefined) patch.groupId = args.groupId;
      if (args.predecessorId !== undefined || args.groupId !== undefined) {
        const tasks = await db.select().from(schema.tasks);
        const self = tasks.find((t) => t.id === args.id);
        if (!self) throw new Error(emsg(ctx.lang, "taskNotFound"));
        const effectiveGroupId =
          args.groupId !== undefined ? args.groupId : (self.groupId ?? null);
        if (args.predecessorId !== undefined) {
          if (args.predecessorId != null) {
            checkTaskPredecessor(
              ctx.lang,
              tasks,
              args.id,
              self.projectId,
              effectiveGroupId,
              args.predecessorId,
            );
          }
          patch.predecessorId = args.predecessorId;
        } else if ((self.groupId ?? null) !== effectiveGroupId) {
          // The task moved packs: a predecessor from the old pack no
          // longer applies.
          patch.predecessorId = null;
        }
      }
      if (Object.keys(patch).length > 0) {
        await db.update(schema.tasks).set(patch).where(eq(schema.tasks.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteTask: defineAction({
    description:
      "Deletes a task; tasks that depended on it lose their predecessor, and an uncertain work item that graduated into it loses its converted-task link (the graduation history stays).",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.tasks)
        .set({ predecessorId: null })
        .where(eq(schema.tasks.predecessorId, args.id));
      await db
        .update(schema.uncertainWorks)
        .set({ convertedTaskId: null })
        .where(eq(schema.uncertainWorks.convertedTaskId, args.id));
      await db.delete(schema.reworkRecords).where(eq(schema.reworkRecords.taskId, args.id));
      await db.delete(schema.tasks).where(eq(schema.tasks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  pullTask: defineAction({
    description:
      "Pull model: a member pulls a pool/group task into their own day bucket and sets the re-estimate.",
    request: z.object({
      taskId: z.number().int().positive(),
      memberId: z.number().int().positive(),
      date: dateStr,
      reEstimate: halfStep(0.5, 3),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireSelfOrLeader(ctx, args.memberId);
      const db = ctx.db<typeof schema>();
      const [task] = await db
        .select()
        .from(schema.tasks)
        .where(eq(schema.tasks.id, args.taskId));
      if (!task) throw new Error(emsg(ctx.lang, "taskNotFound"));
      if (task.waitingSince != null) throw new Error(emsg(ctx.lang, "pullWaiting"));
      if (task.predecessorId != null) {
        const [pred] = await db
          .select({ status: schema.tasks.status })
          .from(schema.tasks)
          .where(eq(schema.tasks.id, task.predecessorId));
        if (pred && pred.status !== "done" && pred.status !== "closed") {
          throw new Error(emsg(ctx.lang, "pullPredWaiting"));
        }
      }
      await db
        .update(schema.tasks)
        .set({
          status: "assigned",
          assigneeId: args.memberId,
          plannedDate: args.date,
          reEstimate: args.reEstimate,
        })
        .where(eq(schema.tasks.id, args.taskId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setReEstimate: defineAction({
    description: "Updates the re-estimate on an assigned task.",
    request: z.object({
      taskId: z.number().int().positive(),
      reEstimate: halfStep(0.5, 3),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireTaskScope(ctx, db, args.taskId);
      await db
        .update(schema.tasks)
        .set({ reEstimate: args.reEstimate })
        .where(eq(schema.tasks.id, args.taskId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  unassignTask: defineAction({
    description: "Returns an assigned task to the pool, clearing assignee and plan date.",
    request: z.object({ taskId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireTaskScope(ctx, db, args.taskId);
      await db
        .update(schema.tasks)
        .set({ status: "pool", assigneeId: null, plannedDate: null })
        .where(eq(schema.tasks.id, args.taskId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  completeTask: defineAction({
    description: "Marks a task done and records the actual buckets spent.",
    request: z.object({
      taskId: z.number().int().positive(),
      actual: halfStep(0, 5),
      date: dateStr,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireTaskScope(ctx, db, args.taskId);
      await db
        .update(schema.tasks)
        .set({
          status: "done",
          actual: args.actual,
          completedDate: args.date,
          waitingFor: null,
          waitingSince: null,
        })
        .where(eq(schema.tasks.id, args.taskId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  closeTaskWithFollowUp: defineAction({
    description:
      "Closes an unfinished task for the day with its actual, and optionally spawns a linked follow-up task for the remainder (chain preserved via parentTaskId).",
    request: z.object({
      taskId: z.number().int().positive(),
      actual: halfStep(0, 5),
      date: dateStr,
      followUpTitle: z.string().trim().min(1).max(120).nullable().optional(),
      followUpPreEstimate: halfStep(0.5, 1).nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      await requireTaskScope(ctx, db, args.taskId);
      const [orig] = await db
        .select()
        .from(schema.tasks)
        .where(eq(schema.tasks.id, args.taskId));
      if (!orig) throw new Error(emsg(ctx.lang, "taskNotFound"));
      await db
        .update(schema.tasks)
        .set({
          status: "closed",
          actual: args.actual,
          completedDate: args.date,
          waitingFor: null,
          waitingSince: null,
        })
        .where(eq(schema.tasks.id, args.taskId));
      if (args.followUpTitle) {
        await db.insert(schema.tasks).values({
          projectId: orig.projectId,
          groupId: orig.groupId,
          title: args.followUpTitle,
          // The remainder is judged by the same definition of done.
          completionCriteria: orig.completionCriteria,
          requiredSkills: orig.requiredSkills,
          volume: orig.volume,
          difficulty: orig.difficulty,
          preEstimate: args.followUpPreEstimate ?? orig.preEstimate,
          priority: orig.priority,
          status: "pool",
          parentTaskId: orig.id,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setTaskWaiting: defineAction({
    description:
      "Marks a task as waiting on someone else (review / customer / other team, free text) from a start date. Waiting consumes no bucket; the wait length is displayed and alerted after 3 days.",
    request: z.object({
      taskId: z.number().int().positive(),
      waitingFor: z.string().trim().min(1).max(120),
      date: dateStr,
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      // Leaders may mark any task; members only their own assigned tasks.
      if (ctx.user?.role !== "leader") {
        await requireTaskScope(ctx, db, args.taskId);
      }
      await db
        .update(schema.tasks)
        .set({ waitingFor: args.waitingFor, waitingSince: args.date })
        .where(eq(schema.tasks.id, args.taskId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  clearTaskWaiting: defineAction({
    description: "Clears a task's waiting state so it can be pulled / worked again.",
    request: z.object({ taskId: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      if (ctx.user?.role !== "leader") {
        await requireTaskScope(ctx, db, args.taskId);
      }
      await db
        .update(schema.tasks)
        .set({ waitingFor: null, waitingSince: null })
        .where(eq(schema.tasks.id, args.taskId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  recordInterruption: defineAction({
    description:
      "Records interruption work after the fact: actuals only, no estimate. Stored as a done task flagged interruption; excluded from EVM and surfaced via the monthly interruption rate.",
    request: z.object({
      projectId: z.number().int().positive(),
      groupId: z.number().int().positive().nullable().optional(),
      title: z.string().trim().min(1).max(120),
      actual: halfStep(0.5, 5),
      date: dateStr,
      memberId: z.number().int().positive(),
    }),
    response: idResponse,
    async handler(ctx, args) {
      requireSelfOrLeader(ctx, args.memberId);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.tasks)
        .values({
          projectId: args.projectId,
          groupId: args.groupId ?? null,
          title: args.title,
          volume: "medium",
          difficulty: "medium",
          preEstimate: null,
          reEstimate: null,
          actual: args.actual,
          status: "done",
          assigneeId: args.memberId,
          plannedDate: args.date,
          completedDate: args.date,
          interruption: true,
        })
        .returning({ id: schema.tasks.id });
      if (!row) throw new Error("recordInterruption: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  recordRework: defineAction({
    description:
      "Records rework: work that came back after a task was completed, linked to the original (done) task with a required reason and the actual buckets it took. No estimate; excluded from EVM like interruption work and surfaced via the rework rate (rework actuals / total actuals) per project and pack. Leaders may record for anyone; members for themselves.",
    request: z.object({
      taskId: z.number().int().positive(),
      reason: z.string().trim().min(1).max(300),
      actual: halfStep(0.5, 5),
      date: dateStr,
      memberId: z.number().int().positive().nullable().optional(),
    }),
    response: idResponse,
    async handler(ctx, args) {
      if (args.memberId != null) requireSelfOrLeader(ctx, args.memberId);
      const db = ctx.db<typeof schema>();
      const [task] = await db
        .select()
        .from(schema.tasks)
        .where(eq(schema.tasks.id, args.taskId));
      if (!task) throw new Error(emsg(ctx.lang, "taskNotFound"));
      if (task.status !== "done") {
        throw new Error(emsg(ctx.lang, "reworkTaskNotDone"));
      }
      const memberId = await resolveActorId(ctx, db, args.memberId);
      const [row] = await db
        .insert(schema.reworkRecords)
        .values({
          taskId: task.id,
          // Snapshot project/pack so rates stay put if the task moves.
          projectId: task.projectId,
          groupId: task.groupId,
          reason: args.reason,
          actual: args.actual,
          date: args.date,
          memberId,
        })
        .returning({ id: schema.reworkRecords.id });
      if (!row) throw new Error("recordRework: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteRework: defineAction({
    description: "Deletes a rework record (leader only; for correcting a mis-record).",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      await db.delete(schema.reworkRecords).where(eq(schema.reworkRecords.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setDayCapacity: defineAction({
    description:
      "Sets a member's bucket capacity for one date (1 normally; 0 or 0.5 on exception days).",
    request: z.object({
      memberId: z.number().int().positive(),
      date: dateStr,
      capacity: z.union([z.literal(0), z.literal(0.5), z.literal(1)]),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireSelfOrLeader(ctx, args.memberId);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.dayBuckets)
        .where(eq(schema.dayBuckets.memberId, args.memberId));
      const existing = rows.find((r) => r.date === args.date);
      if (existing) {
        await db
          .update(schema.dayBuckets)
          .set({ capacity: args.capacity })
          .where(eq(schema.dayBuckets.id, existing.id));
      } else {
        await db.insert(schema.dayBuckets).values({
          memberId: args.memberId,
          date: args.date,
          capacity: args.capacity,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createUncertain: defineAction({
    description:
      "Creates an uncertain work item with a budget cap (max 3 buckets), tracked as LOE outside EVM.",
    request: z.object({
      projectId: z.number().int().positive(),
      groupId: z.number().int().positive().nullable().optional(),
      title: z.string().trim().min(1).max(120),
      budget: halfStep(0.5, 3),
      assigneeId: z.number().int().positive().nullable().optional(),
    }),
    response: idResponse,
    async handler(ctx, args) {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.uncertainWorks)
        .values({
          projectId: args.projectId,
          groupId: args.groupId ?? null,
          title: args.title,
          budget: args.budget,
          assigneeId: args.assigneeId ?? null,
        })
        .returning({ id: schema.uncertainWorks.id });
      if (!row) throw new Error("createUncertain: insert returned no rows");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateUncertain: defineAction({
    description:
      "Updates an uncertain work item's consumed buckets or assignee. Closing an item is not a status flip: use graduateUncertain / quitUncertain so the finding and history are recorded.",
    request: z.object({
      id: z.number().int().positive(),
      consumed: halfStep(0, 30).optional(),
      assigneeId: z.number().int().positive().nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      if (ctx.user?.role !== "leader") {
        // Members may only update uncertain work assigned to themselves.
        const item = await loadUncertain(ctx, db, args.id);
        if (item.assigneeId !== ctx.user?.id) {
          throw new Error(emsg(ctx.lang, "notAssignee"));
        }
        // Reassigning the item is a leader operation.
        if (args.assigneeId !== undefined && args.assigneeId !== item.assigneeId) {
          throw new Error(emsg(ctx.lang, "notAssignee"));
        }
      }
      const patch: Record<string, unknown> = {};
      if (args.consumed !== undefined) patch.consumed = args.consumed;
      if (args.assigneeId !== undefined) patch.assigneeId = args.assigneeId;
      if (Object.keys(patch).length > 0) {
        await db.update(schema.uncertainWorks).set(patch).where(eq(schema.uncertainWorks.id, args.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  extendUncertain: defineAction({
    description:
      "Extends an uncertain work item's budget by the given buckets (leader only, like a pack frame change). The budget is never extended automatically — reaching it only prompts the graduate / extend / quit choice. Each extension is appended to the item's history with who added how much and when.",
    request: z.object({
      id: z.number().int().positive(),
      add: halfStep(0.5, 3),
      actorId: actorIdArg,
    }),
    response: z.object({ budget: z.number() }),
    async handler(ctx, args) {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const item = await loadUncertain(ctx, db, args.id);
      requireUncertainActive(ctx, item);
      const actorId = await resolveActorId(ctx, db, args.actorId);
      const budget = item.budget + args.add;
      await db
        .update(schema.uncertainWorks)
        .set({ budget })
        .where(eq(schema.uncertainWorks.id, args.id));
      await db.insert(schema.uncertainEvents).values({
        uncertainId: args.id,
        kind: "extended",
        amount: args.add,
        budgetAfter: budget,
        actorId,
      });
      ctx.invalidateQueries();
      return { budget };
    },
  }),

  graduateUncertain: defineAction({
    description:
      "Graduates an uncertain work item to a regular task: records the required one-line finding, creates the task (same project/pack as the LOE item, pool status) linked from the LOE item, returns the unspent budget, and appends the decision to the history. Leader, or the assignee for their own item.",
    request: z.object({
      id: z.number().int().positive(),
      finding: z.string().max(200),
      taskTitle: z.string().trim().min(1).max(120),
      volume: volumeEnum.optional(),
      difficulty: difficultyEnum.optional(),
      preEstimate: halfStep(0.5, 1).nullable().optional(),
      completionCriteria: criteriaStr,
      actorId: actorIdArg,
    }),
    response: z.object({ taskId: z.number(), returnedBudget: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const item = await loadUncertain(ctx, db, args.id);
      requireUncertainScope(ctx, item);
      requireUncertainActive(ctx, item);
      const finding = normalizeFinding(args.finding);
      if (finding == null) throw new Error(emsg(ctx.lang, "findingRequired"));
      const actorId = await resolveActorId(ctx, db, args.actorId);
      const returnedBudget = Math.max(0, item.budget - item.consumed);
      const [task] = await db
        .insert(schema.tasks)
        .values({
          projectId: item.projectId,
          groupId: item.groupId,
          title: args.taskTitle,
          completionCriteria: normalizeCriteria(args.completionCriteria),
          volume: args.volume ?? "medium",
          difficulty: args.difficulty ?? "medium",
          preEstimate: args.preEstimate ?? null,
          status: "pool",
        })
        .returning({ id: schema.tasks.id });
      if (!task) throw new Error("graduateUncertain: insert returned no rows");
      await db
        .update(schema.uncertainWorks)
        .set({
          status: "converted",
          finding,
          convertedTaskId: task.id,
          returnedBudget,
        })
        .where(eq(schema.uncertainWorks.id, args.id));
      await db.insert(schema.uncertainEvents).values({
        uncertainId: args.id,
        kind: "graduated",
        amount: returnedBudget,
        budgetAfter: item.budget,
        finding,
        convertedTaskId: task.id,
        actorId,
      });
      ctx.invalidateQueries();
      return { taskId: task.id, returnedBudget };
    },
  }),

  quitUncertain: defineAction({
    description:
      "Quits an uncertain work item without converting it: records it as finished, keeps an optional one-line finding, returns the unspent budget, and appends the decision to the history. Leader, or the assignee for their own item.",
    request: z.object({
      id: z.number().int().positive(),
      finding: findingStr,
      actorId: actorIdArg,
    }),
    response: z.object({ returnedBudget: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const item = await loadUncertain(ctx, db, args.id);
      requireUncertainScope(ctx, item);
      requireUncertainActive(ctx, item);
      const finding = normalizeFinding(args.finding);
      const actorId = await resolveActorId(ctx, db, args.actorId);
      const returnedBudget = Math.max(0, item.budget - item.consumed);
      await db
        .update(schema.uncertainWorks)
        .set({ status: "done", finding, returnedBudget })
        .where(eq(schema.uncertainWorks.id, args.id));
      await db.insert(schema.uncertainEvents).values({
        uncertainId: args.id,
        kind: "quit",
        amount: returnedBudget,
        budgetAfter: item.budget,
        finding,
        actorId,
      });
      ctx.invalidateQueries();
      return { returnedBudget };
    },
  }),

  deleteUncertain: defineAction({
    description:
      "Deletes an uncertain work item and its decision history. A task it graduated into is kept.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.uncertainEvents)
        .where(eq(schema.uncertainEvents.uncertainId, args.id));
      await db.delete(schema.uncertainWorks).where(eq(schema.uncertainWorks.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  requestAddition: defineAction({
    description:
      "Submits a leader-approval request to add a new task or uncertain work item, with an optional applicant comment; opens round 1 of the request's history.",
    request: z.object({
      kind: z.enum(["task", "uncertain"]),
      projectId: z.number().int().positive(),
      groupId: z.number().int().positive().nullable().optional(),
      title: z.string().trim().min(1).max(120),
      completionCriteria: criteriaStr,
      requiredSkills: skillsArg,
      volume: volumeEnum.nullable().optional(),
      difficulty: difficultyEnum.nullable().optional(),
      buckets: halfStep(0.5, 3).nullable().optional(),
      requestedById: z.number().int().positive().nullable().optional(),
      comment: z.string().trim().max(500).nullable().optional(),
    }),
    response: idResponse,
    async handler(ctx, args) {
      // The applicant must be the logged-in user (leaders may file for anyone).
      if (ctx.user?.role !== "leader" && args.requestedById !== ctx.user?.id) {
        throw new Error(emsg(ctx.lang, "notRequester"));
      }
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.approvalRequests)
        .values({
          kind: args.kind,
          projectId: args.projectId,
          groupId: args.groupId ?? null,
          title: args.title,
          completionCriteria:
            args.kind === "task" ? normalizeCriteria(args.completionCriteria) : null,
          requiredSkills:
            args.kind === "task" ? skillsToDb(args.requiredSkills) : null,
          volume: args.volume ?? null,
          difficulty: args.difficulty ?? null,
          buckets: args.buckets ?? null,
          requestedById: args.requestedById ?? null,
          status: "pending",
        })
        .returning({ id: schema.approvalRequests.id });
      if (!row) throw new Error("requestAddition: insert returned no rows");
      await db.insert(schema.approvalRounds).values({
        requestId: row.id,
        round: 1,
        comment: args.comment ?? null,
        submittedById: args.requestedById ?? null,
      });
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  resolveApproval: defineAction({
    description:
      "Leader approves or rejects an addition request, recording the decider, decision time and an optional decision comment on the current round; approval materializes the task (pool) or uncertain work item.",
    request: z.object({
      id: z.number().int().positive(),
      approve: z.boolean(),
      comment: z.string().trim().max(500).nullable().optional(),
      decidedById: z.number().int().positive().nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const [req] = await db
        .select()
        .from(schema.approvalRequests)
        .where(eq(schema.approvalRequests.id, args.id));
      if (!req) throw new Error(emsg(ctx.lang, "approvalNotFound"));
      if (req.status !== "pending") throw new Error(emsg(ctx.lang, "approvalAlreadyResolved"));
      await db
        .update(schema.approvalRequests)
        .set({ status: args.approve ? "approved" : "rejected" })
        .where(eq(schema.approvalRequests.id, args.id));
      const rounds = await db
        .select()
        .from(schema.approvalRounds)
        .where(eq(schema.approvalRounds.requestId, args.id));
      const open = rounds.find((r) => r.decision == null);
      const decisionFields = {
        decision: (args.approve ? "approved" : "rejected") as "approved" | "rejected",
        decisionComment: args.comment ?? null,
        decidedById: args.decidedById ?? null,
        decidedAt: new Date(),
      };
      if (open) {
        await db
          .update(schema.approvalRounds)
          .set(decisionFields)
          .where(eq(schema.approvalRounds.id, open.id));
      } else {
        // Legacy request without rounds: record the decision as a round
        // so the history is complete from here on.
        await db.insert(schema.approvalRounds).values({
          requestId: args.id,
          round: rounds.length + 1,
          comment: null,
          submittedById: req.requestedById,
          submittedAt: req.createdAt,
          ...decisionFields,
        });
      }
      if (args.approve) {
        if (req.kind === "task") {
          await db.insert(schema.tasks).values({
            projectId: req.projectId,
            groupId: req.groupId,
            title: req.title,
            completionCriteria: req.completionCriteria,
            requiredSkills: req.requiredSkills,
            volume: req.volume ?? "medium",
            difficulty: req.difficulty ?? "medium",
            preEstimate: req.buckets != null ? Math.min(req.buckets, 1) : null,
            status: "pool",
          });
        } else {
          await db.insert(schema.uncertainWorks).values({
            projectId: req.projectId,
            groupId: req.groupId,
            title: req.title,
            budget: req.buckets ?? 1,
            status: "active",
          });
        }
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  resubmitApproval: defineAction({
    description:
      "Resubmits a rejected addition request with revised content and a new applicant comment; appends a new round to the request's history (past rejections and their comments are preserved) and returns it to pending.",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(120),
      completionCriteria: criteriaStr,
      requiredSkills: skillsArg,
      volume: volumeEnum.nullable().optional(),
      difficulty: difficultyEnum.nullable().optional(),
      buckets: halfStep(0.5, 3).nullable().optional(),
      groupId: z.number().int().positive().nullable().optional(),
      comment: z.string().trim().max(500).nullable().optional(),
      requestedById: z.number().int().positive().nullable().optional(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      const db = ctx.db<typeof schema>();
      const [req] = await db
        .select()
        .from(schema.approvalRequests)
        .where(eq(schema.approvalRequests.id, args.id));
      if (!req) throw new Error(emsg(ctx.lang, "approvalNotFound"));
      // Only the original requester may resubmit (leaders may for anyone).
      if (ctx.user?.role !== "leader" && req.requestedById !== ctx.user?.id) {
        throw new Error(emsg(ctx.lang, "notRequester"));
      }
      if (req.status !== "rejected") {
        throw new Error(emsg(ctx.lang, "resubmitOnlyRejected"));
      }
      const patch: Record<string, unknown> = { title: args.title, status: "pending" };
      if (args.completionCriteria !== undefined)
        patch.completionCriteria =
          req.kind === "task" ? normalizeCriteria(args.completionCriteria) : null;
      if (args.requiredSkills !== undefined)
        patch.requiredSkills =
          req.kind === "task" ? skillsToDb(args.requiredSkills) : null;
      if (args.volume !== undefined) patch.volume = args.volume;
      if (args.difficulty !== undefined) patch.difficulty = args.difficulty;
      if (args.buckets !== undefined) patch.buckets = args.buckets;
      if (args.groupId !== undefined) patch.groupId = args.groupId;
      await db
        .update(schema.approvalRequests)
        .set(patch)
        .where(eq(schema.approvalRequests.id, args.id));
      const rounds = await db
        .select()
        .from(schema.approvalRounds)
        .where(eq(schema.approvalRounds.requestId, args.id));
      const nextRound = rounds.reduce((m, r) => Math.max(m, r.round), 0) + 1;
      await db.insert(schema.approvalRounds).values({
        requestId: args.id,
        round: nextRound,
        comment: args.comment ?? null,
        submittedById: args.requestedById ?? req.requestedById,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  setCalendarDay: defineAction({
    description:
      "Sets or clears a working-calendar override for one date: holiday （祝日）, dayoff （非勤務日） or working （勤務日として上書き）; null clears the override and restores the default weekend rule. Display and date-calculation aid only — it never blocks work on that day.",
    request: z.object({
      date: dateStr,
      kind: z.enum(["holiday", "dayoff", "working"]).nullable(),
    }),
    response: okResponse,
    async handler(ctx, args): Promise<z.infer<typeof okResponse>> {
      requireLeader(ctx);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.calendarDays)
        .where(eq(schema.calendarDays.date, args.date));
      const existing = rows[0];
      if (args.kind == null) {
        if (existing) {
          await db.delete(schema.calendarDays).where(eq(schema.calendarDays.id, existing.id));
        }
      } else if (existing) {
        await db
          .update(schema.calendarDays)
          .set({ kind: args.kind })
          .where(eq(schema.calendarDays.id, existing.id));
      } else {
        await db.insert(schema.calendarDays).values({ date: args.date, kind: args.kind });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
