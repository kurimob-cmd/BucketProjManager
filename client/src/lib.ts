// Shared types and pure computations for the bucket model.
// EVM, lightning-line series, alerts and accuracy trends are all derived
// here from the raw state returned by getState — no invented data.

import type { ApiResponse } from "./api";
import { api } from "./api";
import { getLang, t as tr, type Lang } from "./i18n";

export type State = ApiResponse<typeof api, "getState">;
export type Project = State["projects"][number];
export type Member = State["members"][number];
export type Group = State["groups"][number];
export type Task = State["tasks"][number];
export type DayBucket = State["dayBuckets"][number];
export type Uncertain = State["uncertainWorks"][number];
export type UncertainEvent = State["uncertainEvents"][number];
export type Approval = State["approvals"][number];
export type ApprovalRound = State["approvalRounds"][number];
export type FrameChange = State["frameChanges"][number];
export type Rework = State["reworkRecords"][number];
export type CalendarDay = State["calendarDays"][number];

/** Frame-change history of one pack, oldest first. */
export function frameChangesOf(state: State, groupId: number): FrameChange[] {
  return state.frameChanges
    .filter((c) => c.groupId === groupId)
    .sort((a, b) => a.id - b.id);
}

/** Budget-decision history of one uncertain work item, oldest first. */
export function uncertainEventsOf(state: State, uncertainId: number): UncertainEvent[] {
  return state.uncertainEvents
    .filter((e) => e.uncertainId === uncertainId)
    .sort((a, b) => a.id - b.id);
}

/**
 * True when an active LOE item has used up its budget: the trigger to
 * choose graduate / extend / quit. The budget never extends itself,
 * and recording consumption past the budget stays possible (actuals
 * are facts) — the prompt simply stays until a decision is made.
 */
export function uncertainBudgetReached(u: Uncertain): boolean {
  return u.status === "active" && u.consumed >= u.budget;
}

/** Unspent budget that would be handed back by graduating/quitting now. */
export function uncertainRemaining(u: Uncertain): number {
  return Math.max(0, u.budget - u.consumed);
}

/** The LOE item a task graduated from, if any (reverse of the link). */
export function graduatedFrom(state: State, taskId: number): Uncertain | undefined {
  return state.uncertainWorks.find((u) => u.convertedTaskId === taskId);
}

/* ---------------- Working calendar ---------------- */

export type DayKind = "holiday" | "dayoff" | "working" | "weekend" | null;

export const DAY_KIND_LABEL: Record<
  Lang,
  Record<"holiday" | "dayoff" | "working" | "weekend", string>
> = {
  ja: {
    holiday: "祝日",
    dayoff: "休日",
    working: "勤務日",
    weekend: "週末",
  },
  en: {
    holiday: "Holiday",
    dayoff: "Day off",
    working: "Working day",
    weekend: "Weekend",
  },
};

export function dayKindLabels(): Record<"holiday" | "dayoff" | "working" | "weekend", string> {
  return DAY_KIND_LABEL[getLang()];
}

/**
 * What kind of day a date is: an explicit calendar override wins;
 * otherwise Saturday/Sunday are "weekend" (non-working) and weekdays
 * are ordinary working days (null).
 */
export function dayKind(days: CalendarDay[], date: string): DayKind {
  const override = days.find((d) => d.date === date);
  if (override) return override.kind;
  const dow = new Date(`${date}T00:00:00`).getDay();
  return dow === 0 || dow === 6 ? "weekend" : null;
}

export function isWorkingDay(days: CalendarDay[], date: string): boolean {
  const k = dayKind(days, date);
  return k === null || k === "working";
}

/** First working day strictly after the given date (non-working days are skipped forward). */
export function nextWorkingDay(days: CalendarDay[], date: string): string {
  let cur = shiftDate(date, 1);
  let guard = 0;
  while (!isWorkingDay(days, cur) && guard < 62) {
    cur = shiftDate(cur, 1);
    guard += 1;
  }
  return cur;
}

export const APPROVAL_STATUS_LABEL: Record<Lang, Record<Approval["status"], string>> = {
  ja: {
    pending: "承認待ち",
    approved: "承認済み",
    rejected: "否決（再申請可能）",
  },
  en: {
    pending: "Pending",
    approved: "Approved",
    rejected: "Rejected (can resubmit)",
  },
};

export function approvalStatusLabels(): Record<Approval["status"], string> {
  return APPROVAL_STATUS_LABEL[getLang()];
}

/** "2026-11-27T13:23:16.885Z" -> "2026-11-27 22:23" (viewer-local). */
export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Rounds of one approval request, oldest first. */
export function roundsOf(state: State, requestId: number): ApprovalRound[] {
  return state.approvalRounds
    .filter((r) => r.requestId === requestId)
    .sort((a, b) => a.round - b.round || a.id - b.id);
}

export const VOLUME_LABEL: Record<Lang, Record<Task["volume"], string>> = {
  ja: { small: "小", medium: "中", large: "大" },
  en: { small: "Small", medium: "Medium", large: "Large" },
};
export const DIFFICULTY_LABEL: Record<Lang, Record<Task["difficulty"], string>> = {
  ja: { low: "低", medium: "中", high: "高" },
  en: { low: "Low", medium: "Medium", high: "High" },
};
export const STATUS_LABEL: Record<Lang, Record<Task["status"], string>> = {
  ja: { pool: "プール", assigned: "割当済", done: "完了", closed: "未完了クローズ" },
  en: { pool: "Pool", assigned: "Assigned", done: "Done", closed: "Closed (incomplete)" },
};

export function volumeLabels(): Record<Task["volume"], string> {
  return VOLUME_LABEL[getLang()];
}
export function difficultyLabels(): Record<Task["difficulty"], string> {
  return DIFFICULTY_LABEL[getLang()];
}
export function statusLabels(): Record<Task["status"], string> {
  return STATUS_LABEL[getLang()];
}

export function dateStr(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function todayStr(): string {
  return dateStr(new Date());
}

export function shiftDate(base: string, days: number): string {
  const d = new Date(`${base}T00:00:00`);
  d.setDate(d.getDate() + days);
  return dateStr(d);
}

export function fmtB(n: number | null | undefined): string {
  if (n == null) return "—";
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}

export function fmtRatio(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return n.toFixed(2);
}

export function capacityFor(state: State, memberId: number, date: string): number {
  const row = state.dayBuckets.find((b) => b.memberId === memberId && b.date === date);
  return row ? row.capacity : 1;
}

/**
 * How much of a member's bucket is filled on a date: the member's tasks
 * planned for that day, counted at actual ?? re-estimate ?? pre-estimate.
 */
export function dayUsed(state: State, memberId: number, date: string): number {
  return state.tasks
    // Waiting tasks consume no bucket while they wait.
    .filter(
      (t) => t.assigneeId === memberId && t.plannedDate === date && t.waitingSince == null,
    )
    .reduce((s, t) => s + (t.actual ?? t.reEstimate ?? t.preEstimate ?? 0), 0);
}

/* ---------------- Weeks (Monday start) ---------------- */

export const WEEKDAY_SHORT: Record<Lang, string[]> = {
  ja: ["月", "火", "水", "木", "金", "土", "日"],
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
};

/** Short weekday name (Monday-first tables) for a date, in the UI language. */
export function weekdayShort(date: string): string {
  const dow = new Date(`${date}T00:00:00`).getDay(); // 0 = Sunday
  return WEEKDAY_SHORT[getLang()][(dow + 6) % 7] ?? "";
}

/** Monday of the week containing the date (weeks start on Monday). */
export function weekStartOf(date: string): string {
  const dow = new Date(`${date}T00:00:00`).getDay(); // 0 = Sunday
  return shiftDate(date, -((dow + 6) % 7));
}

/** The 7 dates (Mon..Sun) of the week containing the date. */
export function weekDates(date: string): string[] {
  const start = weekStartOf(date);
  return Array.from({ length: 7 }, (_, i) => shiftDate(start, i));
}

/** Tasks that still count toward a group's frame (closed ones handed their remainder to a follow-up). */
export function groupLiveTasks(tasks: Task[], groupId: number): Task[] {
  return tasks.filter((t) => t.groupId === groupId && t.status !== "closed");
}

export function groupFrameSum(tasks: Task[], groupId: number): number {
  return groupLiveTasks(tasks, groupId).reduce((s, t) => s + (t.preEstimate ?? 0), 0);
}

export interface Evm {
  bac: number;
  pv: number;
  ev: number;
  ac: number;
  spi: number | null;
  cpi: number | null;
  taskCount: number;
  doneCount: number;
}

/**
 * EVM in bucket units over one task list — the single definition behind
 * projectEvm / groupEvm, so every roll-up agrees. Uncertain work (LOE)
 * is excluded by construction — it lives in a separate table.
 * BAC = sum of pre-estimates. PV = pre-estimates of tasks whose planned
 * day has arrived. EV = pre-estimates of done tasks (0/100 rule).
 * AC = actuals of done + closed tasks.
 */
function evmOfTasks(all: Task[], today: string): Evm {
  // Interruption work (actuals only, no estimate) is excluded from EVM
  // like LOE; it is surfaced via the monthly interruption rate instead.
  // Rework is excluded the same way (separate table, so it never enters
  // here): the original task already earned its EV under the 0/100
  // rule, and folding bounce cost into AC would rewrite CPI for work
  // whose estimate never covered the bounce. It is surfaced as the
  // rework rate instead (see reworkStats below).
  const mine = all.filter((t) => !t.interruption);
  const bac = mine.reduce((s, t) => s + (t.preEstimate ?? 0), 0);
  const pv = mine
    .filter((t) => t.plannedDate != null && t.plannedDate <= today)
    .reduce((s, t) => s + (t.preEstimate ?? 0), 0);
  const ev = mine
    .filter((t) => t.status === "done")
    .reduce((s, t) => s + (t.preEstimate ?? 0), 0);
  const ac = mine
    .filter((t) => t.status === "done" || t.status === "closed")
    .reduce((s, t) => s + (t.actual ?? 0), 0);
  return {
    bac,
    pv,
    ev,
    ac,
    spi: pv > 0 ? ev / pv : null,
    cpi: ac > 0 ? ev / ac : null,
    taskCount: mine.length,
    doneCount: mine.filter((t) => t.status === "done").length,
  };
}

/** EVM in bucket units for one project. */
export function projectEvm(tasks: Task[], projectId: number, today: string): Evm {
  return evmOfTasks(tasks.filter((t) => t.projectId === projectId), today);
}

/** EVM of a single pack, with exactly the same definitions as projectEvm. */
export function groupEvm(tasks: Task[], groupId: number, today: string): Evm {
  return evmOfTasks(tasks.filter((t) => t.groupId === groupId), today);
}

/** Sums EVM parts; SPI/CPI are re-derived from the summed PV/EV/AC. */
export function sumEvm(parts: Evm[]): Evm {
  const bac = parts.reduce((s, e) => s + e.bac, 0);
  const pv = parts.reduce((s, e) => s + e.pv, 0);
  const ev = parts.reduce((s, e) => s + e.ev, 0);
  const ac = parts.reduce((s, e) => s + e.ac, 0);
  return {
    bac,
    pv,
    ev,
    ac,
    spi: pv > 0 ? ev / pv : null,
    cpi: ac > 0 ? ev / ac : null,
    taskCount: parts.reduce((s, e) => s + e.taskCount, 0),
    doneCount: parts.reduce((s, e) => s + e.doneCount, 0),
  };
}

/* ------------------------------------------------------------------ */
/* Lightning line (稲妻線), Gantt form.                                */
/* Rows run down the vertical axis, dates along the horizontal axis.   */
/* Each row has a planned bar; the progress point sits where the       */
/* actual progress (as of the reference date) falls inside that bar.   */
/* Joining the points across rows gives the zigzag progress line:      */
/* points bulging left of the reference-date line are behind schedule, */
/* points sticking out to the right are ahead (MS Project semantics).  */
/* ------------------------------------------------------------------ */

export type ProgressStatus = "done" | "behind" | "ahead" | "ontrack" | "future";

export const PROGRESS_STATUS_LABEL: Record<Lang, Record<ProgressStatus, string>> = {
  ja: {
    done: "完了",
    behind: "遅延",
    ahead: "先行",
    ontrack: "予定どおり",
    future: "未開始",
  },
  en: {
    done: "Done",
    behind: "Behind",
    ahead: "Ahead",
    ontrack: "On track",
    future: "Not started",
  },
};

export function progressStatusLabels(): Record<ProgressStatus, string> {
  return PROGRESS_STATUS_LABEL[getLang()];
}

export interface GanttRow {
  key: string;
  label: string;
  /** Small print under the label: numbers behind the judgement. */
  sub: string;
  planStart: string | null;
  planEnd: string | null;
  /** Progress 0..1, evaluated as of the reference date. */
  progress: number;
  /**
   * Position of the progress point as a float day number, anchored at
   * the reference date: on the reference line when on schedule, shifted
   * left by the delay (or right by the lead) in days otherwise — never
   * at the bar's start or end date itself. Null when there is no bar.
   */
  moment: number | null;
  status: ProgressStatus;
}

/** Whole days since the epoch for a "YYYY-MM-DD" string (local midnight). */
export function dayNumber(date: string): number {
  return Math.round(new Date(`${date}T00:00:00`).getTime() / 86400000);
}

function judgeStatus(
  moment: number,
  planStart: string,
  refDate: string,
  done: boolean,
): ProgressStatus {
  if (done) return "done";
  // The reference line stands at the end of the reference day: everything
  // completed on or before that day counts as actual progress.
  const refEnd = dayNumber(refDate) + 1;
  if (moment > refEnd + 1e-6) return "ahead";
  if (planStart > refDate) return "future";
  if (moment < refEnd - 1e-6) return "behind";
  return "ontrack";
}

/**
 * Position of a lightning-line point, anchored at the reference date.
 * The point stands on the reference line (the end of the reference
 * day) unless the work is behind or ahead of plan; then it shifts by
 * the schedule variance in days — left when behind, right when ahead.
 *
 * - Unfinished work: variance = (planned progress position as of the
 *   reference date) − (actual progress position). A row whose start
 *   has not arrived yet has both positions at its start, so it stays
 *   on the line; a row past its start with no progress is behind.
 * - Finished work: variance = planned end − actual finish date, so
 *   finishing late shifts left and finishing early shifts right.
 */
export function lightningMoment(opts: {
  start: string;
  end: string;
  progress: number;
  refDate: string;
  finishedOn: string | null;
}): number {
  const startDay = dayNumber(opts.start);
  const endDay = dayNumber(opts.end);
  const span = endDay - startDay + 1;
  const refEnd = dayNumber(opts.refDate) + 1;
  if (opts.finishedOn != null) {
    return refEnd - (dayNumber(opts.finishedOn) - endDay);
  }
  const plannedPos = Math.min(Math.max(refEnd, startDay), endDay + 1);
  const actualPos = startDay + opts.progress * span;
  return refEnd - (plannedPos - actualPos);
}

export interface TaskReadiness {
  /** True when the task can be started (no predecessor, or predecessor finished). */
  ready: boolean;
  /** Title of the predecessor task still being waited on, if any. */
  waitingOn: string | null;
}

/**
 * Finish-to-start readiness for one task (lightweight signal only):
 * a task waits while its predecessor task in the same pack is neither
 * done nor closed. Tasks without a predecessor are always ready.
 */
export function taskReadiness(state: State, task: Task): TaskReadiness {
  if (task.predecessorId == null) return { ready: true, waitingOn: null };
  const pred = state.tasks.find((t) => t.id === task.predecessorId);
  if (!pred) return { ready: true, waitingOn: null };
  const predDone = pred.status === "done" || pred.status === "closed";
  return { ready: predDone, waitingOn: predDone ? null : pred.title };
}

/** Ids of tasks that (transitively) depend on the given task — used to keep cycle options out of selects. */
export function taskDependents(state: State, taskId: number): Set<number> {
  const result = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const t of state.tasks) {
      if (
        t.predecessorId != null &&
        (t.predecessorId === taskId || result.has(t.predecessorId)) &&
        !result.has(t.id)
      ) {
        result.add(t.id);
        changed = true;
      }
    }
  }
  return result;
}

/**
 * Orders tasks along their predecessor chains (predecessors first), so
 * the lightning line reads in working order. Ties and tasks outside any
 * chain keep priority order; leftovers from a (theoretically
 * impossible) cycle are appended in priority order.
 */
export function orderTasksByChain(tasks: Task[]): Task[] {
  const byPriority = (a: Task, b: Task) => a.priority - b.priority || a.id - b.id;
  const ids = new Set(tasks.map((t) => t.id));
  const remaining = [...tasks].sort(byPriority);
  const placed = new Set<number>();
  const result: Task[] = [];
  let progress = true;
  while (remaining.length > 0 && progress) {
    progress = false;
    for (let i = 0; i < remaining.length; i++) {
      const t = remaining[i];
      if (!t) continue;
      if (
        t.predecessorId == null ||
        !ids.has(t.predecessorId) ||
        placed.has(t.predecessorId)
      ) {
        result.push(t);
        placed.add(t.id);
        remaining.splice(i, 1);
        i -= 1;
        progress = true;
      }
    }
  }
  result.push(...remaining);
  return result;
}

/**
 * Gantt rows for one pack: one row per task, ordered along the
 * predecessor chains. A task's planned bar is its planned day (the day
 * it was pulled into a member's bucket); before it is pulled, the bar
 * sits on its creation day. Progress is 0/100 — done (with completion
 * on or before the reference date) or not.
 */
export function taskGanttRows(state: State, group: Group, refDate: string): GanttRow[] {
  const tasks = orderTasksByChain(state.tasks.filter((t) => t.groupId === group.id));
  return tasks.map((t) => {
    const start = t.plannedDate ?? t.createdAt.slice(0, 10);
    const doneAsOf =
      t.status === "done" && t.completedDate != null && t.completedDate <= refDate;
    const closedAsOf =
      t.status === "closed" && t.completedDate != null && t.completedDate <= refDate;
    const progress = doneAsOf ? 1 : 0;
    const moment = lightningMoment({
      start,
      end: start,
      progress,
      refDate,
      finishedOn: doneAsOf ? (t.completedDate ?? null) : null,
    });
    const shortDate = (d: string | null | undefined) =>
      d ? d.slice(5).replace("-", "/") : "";
    const sub = [
      t.plannedDate
        ? tr("lib.subPlanned", { date: shortDate(t.plannedDate) })
        : tr("lib.subUnassigned"),
      doneAsOf
        ? tr("lib.subDone", { date: shortDate(t.completedDate) })
        : closedAsOf
          ? tr("lib.subClosed")
          : null,
      t.predecessorId != null
        ? tr("lib.subPredecessor", {
            title: state.tasks.find((x) => x.id === t.predecessorId)?.title ?? "?",
          })
        : null,
      tr("lib.subInitial", { v: fmtB(t.preEstimate) }),
    ]
      .filter((p) => p != null)
      .join(getLang() === "ja" ? " ・ " : " · ");
    return {
      key: `task-${t.id}`,
      label: t.title,
      sub,
      planStart: start,
      planEnd: start,
      progress,
      moment,
      status: judgeStatus(moment, start, refDate, doneAsOf),
    };
  });
}

/** A pack counts as complete when it has tasks and every one is done or closed. */
export function groupIsComplete(state: State, groupId: number): boolean {
  const tasks = state.tasks.filter((t) => t.groupId === groupId);
  return tasks.length > 0 && tasks.every((t) => t.status === "done" || t.status === "closed");
}

export interface PackReadiness {
  /** True when the pack can be started (no predecessor, or predecessor complete). */
  ready: boolean;
  /** Name of the predecessor pack still being waited on, if any. */
  waitingOn: string | null;
  /** True when this pack itself is complete. */
  done: boolean;
}

/** Finish-to-start readiness: a pack waits until its predecessor pack is complete. */
export function packReadiness(state: State, group: Group): PackReadiness {
  const done = groupIsComplete(state, group.id);
  if (group.predecessorId == null) return { ready: true, waitingOn: null, done };
  const pred = state.groups.find((g) => g.id === group.predecessorId);
  if (!pred) return { ready: true, waitingOn: null, done };
  const predDone = groupIsComplete(state, pred.id);
  return { ready: predDone, waitingOn: predDone ? null : pred.name, done };
}

/** Ids of packs that (transitively) depend on the given pack — used to keep cycle options out of selects. */
export function packDependents(state: State, groupId: number): Set<number> {
  const result = new Set<number>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const g of state.groups) {
      if (
        g.predecessorId != null &&
        (g.predecessorId === groupId || result.has(g.predecessorId)) &&
        !result.has(g.id)
      ) {
        result.add(g.id);
        changed = true;
      }
    }
  }
  return result;
}

/**
 * Orders packs along their dependency chains (predecessors first), so the
 * chain reads 要件定義 → 基本設計 → …. Packs outside any chain keep the
 * usual due-date order; leftovers from a (theoretically impossible) cycle
 * are appended in due-date order.
 */
export function orderPacksByChain(groups: Group[]): Group[] {
  const byDue = (a: Group, b: Group) =>
    (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999") || a.id - b.id;
  const ids = new Set(groups.map((g) => g.id));
  const remaining = [...groups].sort(byDue);
  const placed = new Set<number>();
  const result: Group[] = [];
  let progress = true;
  while (remaining.length > 0 && progress) {
    progress = false;
    for (let i = 0; i < remaining.length; i++) {
      const g = remaining[i];
      if (!g) continue;
      if (
        g.predecessorId == null ||
        !ids.has(g.predecessorId) ||
        placed.has(g.predecessorId)
      ) {
        result.push(g);
        placed.add(g.id);
        remaining.splice(i, 1);
        i -= 1;
        progress = true;
      }
    }
  }
  result.push(...remaining);
  return result;
}

/**
 * Planned window of each pack in a project. A pack's window runs from
 * its placement date (creation) to its due date; a pack with a
 * predecessor starts on the next working day after the predecessor's
 * planned end (finish-to-start; non-working days are skipped forward),
 * following the chain.
 */
export function packWindows(
  state: State,
  projectId: number,
): Map<number, { start: string; end: string }> {
  const groups = state.groups.filter((g) => g.projectId === projectId);
  const byId = new Map(groups.map((g) => [g.id, g]));
  const windowOf = new Map<number, { start: string; end: string }>();
  const resolving = new Set<number>();
  const resolveWindow = (g: Group): { start: string; end: string } => {
    const cached = windowOf.get(g.id);
    if (cached) return cached;
    let start = g.createdAt.slice(0, 10);
    if (g.predecessorId != null && !resolving.has(g.id)) {
      const pred = byId.get(g.predecessorId);
      if (pred) {
        resolving.add(g.id);
        const predWindow = resolveWindow(pred);
        resolving.delete(g.id);
        const afterPred = nextWorkingDay(state.calendarDays, predWindow.end);
        if (afterPred > start) start = afterPred;
      }
    }
    let end = g.dueDate ?? start;
    if (end < start) end = start;
    const w = { start, end };
    windowOf.set(g.id, w);
    return w;
  };
  for (const g of groups) resolveWindow(g);
  return windowOf;
}

/**
 * Gantt rows for the project-wide lightning line: one row per pack, in
 * chain order. The bar is the pack's planned window; progress is EV as
 * of the reference date (pre-estimates of tasks completed by then)
 * divided by the pack's frame.
 */
export function packGanttRows(state: State, projectId: number, refDate: string): GanttRow[] {
  const groups = orderPacksByChain(state.groups.filter((g) => g.projectId === projectId));
  const windows = packWindows(state, projectId);
  return groups.map((g) => {
    const fallback = g.createdAt.slice(0, 10);
    const w = windows.get(g.id) ?? { start: fallback, end: g.dueDate ?? fallback };
    const tasks = state.tasks.filter((t) => t.groupId === g.id);
    const ev = tasks
      .filter((t) => t.status === "done" && t.completedDate != null && t.completedDate <= refDate)
      .reduce((s, t) => s + (t.preEstimate ?? 0), 0);
    const progress = g.frame > 0 ? Math.min(1, ev / g.frame) : 0;
    const doneAsOf =
      tasks.length > 0 &&
      tasks.every(
        (t) =>
          (t.status === "done" || t.status === "closed") &&
          t.completedDate != null &&
          t.completedDate <= refDate,
      );
    const finishDates = tasks
      .map((t) => t.completedDate)
      .filter((d): d is string => d != null && d <= refDate)
      .sort();
    const moment = lightningMoment({
      start: w.start,
      end: w.end,
      progress,
      refDate,
      finishedOn: doneAsOf ? (finishDates[finishDates.length - 1] ?? null) : null,
    });
    return {
      key: `pack-${g.id}`,
      label: g.name,
      sub: tr("lib.packSub", {
        ev: fmtB(ev),
        frame: fmtB(g.frame),
        pct: Math.round(progress * 100),
      }),
      planStart: w.start,
      planEnd: w.end,
      progress,
      moment,
      status: judgeStatus(moment, w.start, refDate, doneAsOf),
    };
  });
}

/* ------------------------------------------------------------------ */
/* Pack categories. A category is a plain label on a pack (e.g.        */
/* 詳細設計書): it carries no frame, due date or gate semantics. It    */
/* exists so a project with dozens of same-kind packs can be read as   */
/* a whole — grouped on the pack screen and rolled up in EVM.          */
/* ------------------------------------------------------------------ */

export interface PackCategorySection {
  /** Null = the uncategorized packs, always the final section. */
  category: string | null;
  groups: Group[];
}

/**
 * Buckets packs (already in display order) into one section per
 * category, ordered by first appearance; packs inside a section keep
 * the incoming order, and uncategorized packs form the last section.
 */
export function groupPacksByCategory(groups: Group[]): PackCategorySection[] {
  const sections: PackCategorySection[] = [];
  const byCategory = new Map<string, PackCategorySection>();
  let uncategorized: PackCategorySection | null = null;
  for (const g of groups) {
    if (g.category == null) {
      if (!uncategorized) {
        uncategorized = { category: null, groups: [] };
        sections.push(uncategorized);
      }
      uncategorized.groups.push(g);
    } else {
      let section = byCategory.get(g.category);
      if (!section) {
        section = { category: g.category, groups: [] };
        byCategory.set(g.category, section);
        sections.push(section);
      }
      section.groups.push(g);
    }
  }
  if (uncategorized) {
    sections.splice(sections.indexOf(uncategorized), 1);
    sections.push(uncategorized);
  }
  return sections;
}

/** Per-pack lightning status (judgeStatus via packGanttRows), keyed by pack id. */
export function packStatusById(
  state: State,
  projectId: number,
  refDate: string,
): Map<number, ProgressStatus> {
  const map = new Map<number, ProgressStatus>();
  for (const row of packGanttRows(state, projectId, refDate)) {
    map.set(Number(row.key.replace(/^pack-/, "")), row.status);
  }
  return map;
}

export interface PackCategorySummary {
  packCount: number;
  /** Packs whose lightning status is "done". */
  doneCount: number;
  /** Packs started but not done (behind packs included). */
  inProgressCount: number;
  /** Packs whose lightning status is "behind" (a subset of in-progress). */
  behindCount: number;
  /** Sum of the packs' frames. */
  frameSum: number;
  /** Sum of the packs' EVM (per-pack groupEvm values added up). */
  evm: Evm;
  /** ΣEV / ΣBAC × 100, rounded; 0 when ΣBAC is 0. */
  progressPct: number;
}

/** Aggregates one category section: statuses from packGanttRows, money from groupEvm. */
export function summarizePackCategory(
  state: State,
  groups: Group[],
  statusById: Map<number, ProgressStatus>,
  today: string,
): PackCategorySummary {
  let doneCount = 0;
  let inProgressCount = 0;
  let behindCount = 0;
  for (const g of groups) {
    const status = statusById.get(g.id);
    if (status === "done") {
      doneCount += 1;
    } else if (status === "behind") {
      behindCount += 1;
      inProgressCount += 1;
    } else if (status === "ahead" || status === "ontrack") {
      inProgressCount += 1;
    }
  }
  const evm = sumEvm(groups.map((g) => groupEvm(state.tasks, g.id, today)));
  return {
    packCount: groups.length,
    doneCount,
    inProgressCount,
    behindCount,
    frameSum: groups.reduce((s, g) => s + g.frame, 0),
    evm,
    progressPct: evm.bac > 0 ? Math.round((evm.ev / evm.bac) * 100) : 0,
  };
}

export interface CategoryEvm {
  /** Null = uncategorized: packs without a category, plus tasks in no pack. */
  category: string | null;
  evm: Evm;
}

/**
 * Per-category EVM for one project: each row sums the per-pack EVM
 * (groupEvm) of the packs in that category, in category-section order.
 */
export function categoryEvms(state: State, projectId: number, today: string): CategoryEvm[] {
  const groups = orderPacksByChain(state.groups.filter((g) => g.projectId === projectId));
  const sections = groupPacksByCategory(groups).map((section) => ({
    category: section.category,
    evm: sumEvm(section.groups.map((g) => groupEvm(state.tasks, g.id, today))),
  }));
  // Tasks that belong to no pack are folded into the uncategorized row, so
  // the by-category totals reconcile exactly with the project EVM.
  const packless = evmOfTasks(
    state.tasks.filter((t) => t.projectId === projectId && t.groupId == null),
    today,
  );
  if (packless.bac !== 0 || packless.pv !== 0 || packless.ev !== 0 || packless.ac !== 0) {
    const unc = sections.find((s) => s.category === null);
    if (unc) unc.evm = sumEvm([unc.evm, packless]);
    else sections.push({ category: null, evm: packless });
  }
  return sections;
}

export interface Alert {
  id: string;
  text: string;
}

/**
 * Trend alerts, deliberately few and strict: a single miss never fires.
 * - a group's live pre-estimate sum over its frame (the agreed signal)
 * - re-estimates running >= 1.3x pre-estimates across the last several tasks
 * - CPI of the most recent completions materially worse than the ones before
 */
export function computeAlerts(state: State, projectId: number): Alert[] {
  const alerts: Alert[] = [];
  const groups = state.groups.filter((g) => g.projectId === projectId);
  for (const g of groups) {
    const sum = groupFrameSum(state.tasks, g.id);
    if (sum > g.frame) {
      alerts.push({
        id: `frame-${g.id}`,
        text: tr("lib.alertFrame", { name: g.name, sum: fmtB(sum), frame: fmtB(g.frame) }),
      });
    }
  }
  const projectTasks = state.tasks.filter((t) => t.projectId === projectId);
  for (const t of projectTasks) {
    const days = waitingDays(t, todayStr());
    if (days != null && days > 3) {
      alerts.push({
        id: `waiting-${t.id}`,
        text: tr("lib.alertWaiting", {
          title: t.title,
          who: t.waitingFor ?? "",
          days,
        }),
      });
    }
  }
  for (const a of state.approvals) {
    if (a.projectId !== projectId || a.status !== "pending") continue;
    const days = approvalPendingDays(state, a, todayStr());
    if (days != null && days > 3) {
      alerts.push({
        id: `approval-${a.id}`,
        text: tr("lib.alertApproval", { title: a.title, days }),
      });
    }
  }
  const reRatios = projectTasks
    .filter((t) => t.preEstimate != null && t.preEstimate > 0 && t.reEstimate != null)
    .slice(-5)
    .map((t) => (t.reEstimate as number) / (t.preEstimate as number));
  if (reRatios.length >= 3) {
    const avg = reRatios.reduce((s, r) => s + r, 0) / reRatios.length;
    if (avg >= 1.3) {
      alerts.push({
        id: "reestimate-trend",
        text: tr("lib.alertRe", { n: reRatios.length, avg: avg.toFixed(2) }),
      });
    }
  }
  const finished = projectTasks
    .filter(
      (t) =>
        !t.interruption &&
        (t.status === "done" || t.status === "closed") &&
        t.completedDate != null &&
        t.actual != null,
    )
    .sort((a, b) => (a.completedDate as string).localeCompare(b.completedDate as string));
  if (finished.length >= 6) {
    const older = finished.slice(-6, -3);
    const recent = finished.slice(-3);
    const cpiOf = (ts: Task[]) => {
      const ev = ts.reduce((s, t) => s + (t.status === "done" ? (t.preEstimate ?? 0) : 0), 0);
      const ac = ts.reduce((s, t) => s + (t.actual ?? 0), 0);
      return ac > 0 ? ev / ac : null;
    };
    const olderCpi = cpiOf(older);
    const recentCpi = cpiOf(recent);
    if (olderCpi != null && recentCpi != null && recentCpi < 0.9 && recentCpi < olderCpi - 0.1) {
      alerts.push({
        id: "cpi-trend",
        text: tr("lib.alertCpi", {
          prev: olderCpi.toFixed(2),
          recent: recentCpi.toFixed(2),
        }),
      });
    }
  }
  return alerts;
}

export interface AccuracyPoint {
  date: string;
  title: string;
  ratio: number;
}

/** Estimation accuracy for one member: actual / re-estimate (fallback pre-estimate), per finished task. */
export function memberAccuracy(tasks: Task[], memberId: number): AccuracyPoint[] {
  return tasks
    .filter((t) => {
      const base = t.reEstimate ?? t.preEstimate;
      return (
        t.assigneeId === memberId &&
        (t.status === "done" || t.status === "closed") &&
        t.actual != null &&
        base != null &&
        base > 0 &&
        t.completedDate != null
      );
    })
    .sort((a, b) => (a.completedDate as string).localeCompare(b.completedDate as string))
    .map((t) => ({
      date: t.completedDate as string,
      title: t.title,
      ratio: (t.actual as number) / ((t.reEstimate ?? t.preEstimate) as number),
    }));
}

export interface BreakdownRow {
  key: string;
  label: string;
  count: number;
  buckets: number;
  avgRatio: number | null;
}

export function memberBreakdown(
  tasks: Task[],
  memberId: number,
  by: "difficulty" | "volume",
): BreakdownRow[] {
  const labels = by === "difficulty" ? difficultyLabels() : volumeLabels();
  const keys = Object.keys(labels) as Array<Task["difficulty"] | Task["volume"]>;
  return keys.map((key) => {
    const mine = tasks.filter(
      (t) =>
        t.assigneeId === memberId && t[by] === key && t.status !== "pool" && !t.interruption,
    );
    const finished = mine.filter((t) => {
      const base = t.reEstimate ?? t.preEstimate;
      return (
        (t.status === "done" || t.status === "closed") &&
        t.actual != null &&
        base != null &&
        base > 0
      );
    });
    const avgRatio =
      finished.length > 0
        ? finished.reduce(
            (s, t) => s + (t.actual as number) / ((t.reEstimate ?? t.preEstimate) as number),
            0,
          ) / finished.length
        : null;
    return {
      key: String(key),
      label: labels[key as keyof typeof labels],
      count: mine.length,
      buckets: mine.reduce((s, t) => s + (t.actual ?? t.reEstimate ?? t.preEstimate ?? 0), 0),
      avgRatio,
    };
  });
}

/* ---------------- Waiting / interruption / pull order ---------------- */

/** Days a task has been waiting as of `today`; null when not waiting. */
export function waitingDays(task: Task, today: string): number | null {
  if (task.waitingSince == null) return null;
  return Math.max(0, dayNumber(today) - dayNumber(task.waitingSince));
}

/** Days a pool task has been sitting unpulled (since creation). */
export function poolAgeDays(task: Task, today: string): number {
  return Math.max(0, dayNumber(today) - dayNumber(task.createdAt.slice(0, 10)));
}

/**
 * Slack of a pack in days: days until the due date minus the remaining
 * (unfinished, non-interruption) pre-estimate buckets, one bucket per
 * day. Null when the pack has no due date. Smaller = less room.
 */
export function packSlackDays(state: State, group: Group, today: string): number | null {
  if (group.dueDate == null) return null;
  const remaining = state.tasks
    .filter(
      (t) =>
        t.groupId === group.id &&
        !t.interruption &&
        t.status !== "done" &&
        t.status !== "closed",
    )
    .reduce((s, t) => s + (t.preEstimate ?? 0), 0);
  return dayNumber(group.dueDate) - dayNumber(today) - Math.ceil(remaining);
}

export interface InterruptionStats {
  month: string; // "YYYY-MM"
  interruptionActual: number;
  totalActual: number;
  /** interruptionActual / totalActual; null when no actuals that month. */
  rate: number | null;
}

/**
 * Monthly interruption rate over finished tasks completed in `month`:
 * interruption actuals divided by total actuals (done + closed).
 */
export function interruptionStats(tasks: Task[], month: string): InterruptionStats {
  const finished = tasks.filter(
    (t) =>
      (t.status === "done" || t.status === "closed") &&
      t.completedDate != null &&
      t.completedDate.startsWith(month) &&
      t.actual != null,
  );
  const totalActual = finished.reduce((s, t) => s + (t.actual ?? 0), 0);
  const interruptionActual = finished
    .filter((t) => t.interruption)
    .reduce((s, t) => s + (t.actual ?? 0), 0);
  return {
    month,
    interruptionActual,
    totalActual,
    rate: totalActual > 0 ? interruptionActual / totalActual : null,
  };
}

/**
 * Pull order for the pool: pullable tasks first (predecessor finished
 * and not waiting), then — when the pulling member's skills are given —
 * skill match (full match, then partial, then no skill required, then
 * required-but-unmatched), then least pack slack, then longest
 * stagnation, then leader priority. Choice stays free — this only
 * orders the list; unpullable tasks sink to the bottom and are shown
 * as waiting. Skills never block a pull.
 */
export function orderPoolForPull(
  state: State,
  tasks: Task[],
  today: string,
  memberSkills?: string[],
): Task[] {
  const slackOf = (t: Task): number => {
    if (t.groupId == null) return Number.POSITIVE_INFINITY;
    const g = state.groups.find((x) => x.id === t.groupId);
    if (!g) return Number.POSITIVE_INFINITY;
    return packSlackDays(state, g, today) ?? Number.POSITIVE_INFINITY;
  };
  const pullable = (t: Task): boolean =>
    t.waitingSince == null && taskReadiness(state, t).ready;
  const skillTier = (t: Task): number => {
    if (memberSkills === undefined) return 0;
    const m = skillMatch(t.requiredSkills, memberSkills);
    if (m.total === 0) return 2;
    if (m.matched === m.total) return 0;
    if (m.matched > 0) return 1;
    return 3;
  };
  return [...tasks].sort((a, b) => {
    const pa = pullable(a) ? 0 : 1;
    const pb = pullable(b) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    const tier = skillTier(a) - skillTier(b);
    if (tier !== 0) return tier;
    const sa = slackOf(a);
    const sb = slackOf(b);
    if (sa !== sb) return sa - sb;
    const age = poolAgeDays(b, today) - poolAgeDays(a, today);
    if (age !== 0) return age;
    return a.priority - b.priority || a.id - b.id;
  });
}

/* ---------------- Skill tags ---------------- */

/** Parses a comma / Japanese-comma / whitespace separated tag input. */
export function parseSkillsInput(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,、\s]+/)) {
    const tag = raw.trim();
    if (tag === "") continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out.slice(0, 10);
}

export interface SkillMatch {
  /** Required tags the member holds (case-insensitive). */
  matched: number;
  /** Required tags on the task. */
  total: number;
  /** Required tags the member does not hold. */
  missing: string[];
}

export function skillMatch(required: string[], held: string[]): SkillMatch {
  const heldKeys = new Set(held.map((x) => x.toLowerCase()));
  const missing = required.filter((x) => !heldKeys.has(x.toLowerCase()));
  return { matched: required.length - missing.length, total: required.length, missing };
}

/* ---------------- Frame-change reason kinds ---------------- */

export type FrameReasonKind = NonNullable<FrameChange["reasonKind"]>;

export const FRAME_REASON_LABEL: Record<Lang, Record<FrameReasonKind, string>> = {
  ja: { scope: "スコープ増", overrun: "見積もり超過", other: "その他" },
  en: { scope: "Scope growth", overrun: "Estimate overrun", other: "Other" },
};

export function frameReasonLabels(): Record<FrameReasonKind, string> {
  return FRAME_REASON_LABEL[getLang()];
}

/* ---------------- Due-date forecast （期日予報） ---------------- */

export interface PackForecast {
  /** Remaining buckets: unfinished-task estimates + unbroken frame. */
  remaining: number;
  /** Unfinished (pool/assigned, non-interruption) tasks at re ?? pre. */
  taskRemaining: number;
  /** Frame not yet broken into live tasks (max(0, frame - live sum)). */
  unbroken: number;
  /** Everyone on the roster (leaders included): the team. */
  memberCount: number;
  /** Nominal team capacity per working day (1 bucket per member). */
  dailyCapacity: number;
  /** Working days needed at exception-adjusted capacity; null if never. */
  workingDays: number | null;
  /** Forecast landing date; null when capacity never covers remaining. */
  landingDate: string | null;
  dueDate: string | null;
  /** dueDate - landingDate in calendar days; negative = forecast late. */
  diffDays: number | null;
  /** No remaining work (pack finished, or nothing left to break down). */
  complete: boolean;
}

/**
 * Landing forecast for one pack: remaining buckets divided by the
 * team's daily capacity, walked forward over working days.
 *
 * - Remaining = unfinished tasks (re-estimate if set, else
 *   pre-estimate) + the part of the frame not yet broken into tasks,
 *   so an unbroken pack still forecasts from its frame. A pack whose
 *   tasks are all done/closed has nothing remaining.
 * - Capacity = sum of every member's daily capacity (1 normally;
 *   exception days 0 / 0.5 from dayBuckets are honored per date), and
 *   non-working days (weekends / calendar overrides) are skipped.
 * - Assumption, shown with the number: the whole team's capacity goes
 *   to this pack, starting today at full capacity. Other packs and
 *   today's partial progress are not deducted — this is an optimistic
 *   bound for "can this pack land by its due date at all", not a
 *   resource-leveled schedule.
 */
export function packForecast(state: State, group: Group, today: string): PackForecast {
  const tasks = state.tasks.filter((t) => t.groupId === group.id);
  const finished =
    tasks.length > 0 && tasks.every((t) => t.status === "done" || t.status === "closed");
  const taskRemaining = tasks
    .filter(
      (t) => !t.interruption && t.status !== "done" && t.status !== "closed",
    )
    .reduce((sum, t) => sum + (t.reEstimate ?? t.preEstimate ?? 0), 0);
  const unbroken = finished
    ? 0
    : Math.max(0, group.frame - groupFrameSum(state.tasks, group.id));
  const remaining = finished ? 0 : taskRemaining + unbroken;
  const memberCount = state.members.length;
  const dailyCapacity = memberCount;
  let workingDays: number | null = null;
  let landingDate: string | null = null;
  if (remaining <= 0) {
    workingDays = 0;
    landingDate = today;
  } else if (memberCount > 0) {
    let accumulated = 0;
    let days = 0;
    for (let i = 0; i < 730; i++) {
      const date = shiftDate(today, i);
      if (!isWorkingDay(state.calendarDays, date)) continue;
      const capacity = state.members.reduce(
        (sum, m) => sum + capacityFor(state, m.id, date),
        0,
      );
      if (capacity <= 0) continue;
      days += 1;
      accumulated += capacity;
      if (accumulated >= remaining - 1e-9) {
        workingDays = days;
        landingDate = date;
        break;
      }
    }
  }
  return {
    remaining,
    taskRemaining,
    unbroken,
    memberCount,
    dailyCapacity,
    workingDays,
    landingDate,
    dueDate: group.dueDate,
    diffDays:
      group.dueDate != null && landingDate != null
        ? dayNumber(group.dueDate) - dayNumber(landingDate)
        : null,
    complete: remaining <= 0,
  };
}

/* ---------------- Rework （手戻り） ---------------- */

/** Rework records against one original task, oldest first. */
export function reworkOfTask(state: State, taskId: number): Rework[] {
  return state.reworkRecords
    .filter((r) => r.taskId === taskId)
    .sort((a, b) => a.id - b.id);
}

export interface ReworkStats {
  reworkActual: number;
  /** Finished-task actuals in scope + rework actuals. */
  totalActual: number;
  /** reworkActual / totalActual; null when no actuals yet. */
  rate: number | null;
  count: number;
}

/**
 * Rework rate in one scope (a project, or one pack when groupId is
 * given): rework actuals divided by total actuals, where the total
 * includes the rework itself — the same shape as the interruption
 * rate. Rework is excluded from EVM (see evmOfTasks); this rate is
 * how its cost stays visible.
 */
export function reworkStats(
  state: State,
  scope: { projectId: number; groupId?: number },
): ReworkStats {
  const records = state.reworkRecords.filter(
    (r) =>
      r.projectId === scope.projectId &&
      (scope.groupId === undefined || r.groupId === scope.groupId),
  );
  const reworkActual = records.reduce((sum, r) => sum + r.actual, 0);
  const taskActual = state.tasks
    .filter(
      (t) =>
        t.projectId === scope.projectId &&
        (scope.groupId === undefined || t.groupId === scope.groupId) &&
        (t.status === "done" || t.status === "closed") &&
        t.actual != null,
    )
    .reduce((sum, t) => sum + (t.actual ?? 0), 0);
  const totalActual = taskActual + reworkActual;
  return {
    reworkActual,
    totalActual,
    rate: totalActual > 0 ? reworkActual / totalActual : null,
    count: records.length,
  };
}

/* ---------------- Approval stagnation （承認滞留） ---------------- */

/**
 * Days the current round of an approval request has been waiting for a
 * decision, as of `today`; null when not pending. Counted from the
 * latest round's submission (resubmission restarts the clock); legacy
 * requests without rounds count from their creation.
 */
export function approvalPendingDays(
  state: State,
  approval: Approval,
  today: string,
): number | null {
  if (approval.status !== "pending") return null;
  const rounds = roundsOf(state, approval.id);
  const submitted = rounds.length > 0
    ? (rounds[rounds.length - 1]?.submittedAt ?? approval.createdAt)
    : approval.createdAt;
  return Math.max(0, dayNumber(today) - dayNumber(submitted.slice(0, 10)));
}
