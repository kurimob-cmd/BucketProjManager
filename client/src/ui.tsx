// Shared UI pieces: form controls bound to the action schemas, task rows,
// EVM panel, lightning-line and accuracy charts, alert banner.

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import {
CartesianGrid,
Line,
LineChart,
ReferenceLine,
ResponsiveContainer,
Tooltip,
XAxis,
YAxis,
} from "recharts";
import type { Actions } from "../../server/src/actions";
import { actionFields } from "./fields";
import { useLang } from "./i18n";
import {
approvalPendingDays,
dayKind,
dayNumber,
difficultyLabels,
fmtB,
fmtDateTime,
fmtRatio,
interruptionStats,
memberAccuracy,
packForecast,
packSlackDays,
poolAgeDays,
progressStatusLabels,
waitingDays,
projectEvm,
graduatedFrom,
reworkOfTask,
reworkStats,
skillMatch,
roundsOf,
shiftDate,
statusLabels,
taskReadiness,
todayStr,
uncertainBudgetReached,
uncertainEventsOf,
uncertainRemaining,
volumeLabels,
type Alert,
type Approval,
type CalendarDay,
type GanttRow,
type Group,
type ProgressStatus,
type State,
type Task,
type Uncertain,
} from "./lib";

export const FIELDS = actionFields<typeof Actions>();

export function Section(props: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="mt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-bold text-[var(--text)]">{props.title}</h2>
        {props.right}
      </div>
      <div className="mt-2">{props.children}</div>
    </section>
  );
}

export function Card(props: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3 ${props.className ?? ""}`}
    >
      {props.children}
    </div>
  );
}

export function ErrText(props: { text: string | null }) {
  if (!props.text) return null;
  return <p className="mt-1 text-sm text-[var(--danger)]">{props.text}</p>;
}

export function BucketSelect(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: number[];
  allowEmpty?: boolean;
}) {
  const { t } = useLang();
  return (
    <label className="block">
      <span className="text-xs text-[var(--dim)]">{props.label}</span>
      <select
        aria-label={props.label}
        className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
      >
        {props.allowEmpty ? <option value="">{t("ui.unset")}</option> : null}
        {props.options.map((o) => (
          <option key={o} value={String(o)}>
            {fmtB(o)}
          </option>
        ))}
      </select>
    </label>
  );
}

export const ESTIMATE_OPTIONS = [0.5, 1];
export const REESTIMATE_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3];
export const BUDGET_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3];
export const ACTUAL_OPTIONS = [0, 0.5, 1, 1.5, 2, 2.5, 3];

export function VolumeDifficultySelects(props: {
  volume: string;
  difficulty: string;
  onVolume: (v: string) => void;
  onDifficulty: (v: string) => void;
}) {
  const { t } = useLang();
  return (
    <>
      <label className="block">
        <span className="text-xs text-[var(--dim)]">{t("ui.volume")}</span>
        <select
          aria-label={t("ui.volume")}
          className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={props.volume}
          onChange={(e) => props.onVolume(e.target.value)}
        >
          {Object.entries(volumeLabels()).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-xs text-[var(--dim)]">{t("ui.difficulty")}</span>
        <select
          aria-label={t("ui.difficulty")}
          className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={props.difficulty}
          onChange={(e) => props.onDifficulty(e.target.value)}
        >
          {Object.entries(difficultyLabels()).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

export function TaskMeta(props: { task: Task }) {
  const { t: tr } = useLang();
  const t = props.task;
  return (
    <span className="text-xs text-[var(--dim)]">
      {tr("ui.metaVolDiff", {
        vol: volumeLabels()[t.volume],
        diff: difficultyLabels()[t.difficulty],
      })}
      {tr("ui.metaSep")}
      {tr("ui.metaInitial", { v: fmtB(t.preEstimate) })}
      {t.reEstimate != null ? tr("ui.metaRe", { v: fmtB(t.reEstimate) }) : ""}
      {t.actual != null ? tr("ui.metaActual", { v: fmtB(t.actual) }) : ""}
      {tr("ui.metaSep")}
      <span
        className={
          t.status === "done"
            ? "text-[var(--ok)]"
            : t.status === "closed"
              ? "text-[var(--danger)]"
              : undefined
        }
      >
        {statusLabels()[t.status]}
      </span>
      {t.parentTaskId != null ? tr("ui.metaFollowUp") : ""}
      {t.interruption ? (
        <span className="ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--danger)]">
          {tr("common.interruptionBadge")}
        </span>
      ) : null}
      {t.requiredSkills.length > 0 ? (
        <span className="ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--dim)]">
          {tr("common.skillTags", { tags: t.requiredSkills.join(", ") })}
        </span>
      ) : null}
    </span>
  );
}

/** Multi-line acceptance/completion criteria, shown only when set. */
export function CriteriaText(props: { label: string; text: string | null }) {
  if (!props.text) return null;
  return (
    <p className="mt-1 whitespace-pre-wrap break-words rounded-md bg-[var(--surface-alt)] px-2 py-1 text-xs text-[var(--text)]">
      {props.label}
    </p>
  );
}

/**
 * Waiting badge: who the task waits on and for how many days.
 * Turns danger-colored after 3 days. Renders nothing when not waiting.
 */
export function WaitingBadge(props: { task: Task }) {
  const { t: tr } = useLang();
  const days = waitingDays(props.task, todayStr());
  if (days == null) return null;
  return (
    <span
      className={`ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
        days > 3 ? "text-[var(--danger)]" : "text-[var(--dim)]"
      }`}
    >
      {tr("common.waitingBadge", { who: props.task.waitingFor ?? "", days })}
    </span>
  );
}

/** Pool stagnation + pack slack badges for pull ordering. */
export function PoolBadges(props: { state: State; task: Task }) {
  const { t: tr } = useLang();
  const today = todayStr();
  const age = poolAgeDays(props.task, today);
  const group =
    props.task.groupId != null
      ? props.state.groups.find((g) => g.id === props.task.groupId)
      : null;
  const slack = group ? packSlackDays(props.state, group, today) : null;
  return (
    <>
      <span
        className={`ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
          age > 3 ? "text-[var(--danger)]" : "text-[var(--dim)]"
        }`}
      >
        {tr("common.poolAge", { days: age })}
      </span>
      {slack != null ? (
        <span
          className={`ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
            slack < 0 ? "text-[var(--danger)]" : "text-[var(--dim)]"
          }`}
        >
          {tr("common.packSlack", { days: slack })}
        </span>
      ) : null}
    </>
  );
}

/**
 * Readiness signal for a task with a predecessor in the same pack:
 * 「先行待ち」 while the predecessor is unfinished, 着手可 once it is
 * done or closed. Display only — the dependency never reschedules
 * anything. Renders nothing for finished tasks or tasks without a
 * predecessor.
 */
export function TaskReadinessBadge(props: { state: State; task: Task }) {
  const { t: tr } = useLang();
  const t = props.task;
  if (t.predecessorId == null || t.status === "done" || t.status === "closed") return null;
  const pred = props.state.tasks.find((x) => x.id === t.predecessorId);
  if (!pred) return null;
  const r = taskReadiness(props.state, t);
  return r.ready ? (
    <span className="ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
      {tr("ui.readyBadge", { title: pred.title })}
    </span>
  ) : (
    <span className="ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--danger)]">
      {tr("ui.waitingBadge", { title: r.waitingOn ?? "" })}
    </span>
  );
}

/**
 * Timeline of one approval request: every submission round with the
 * applicant's comment, and every decision with the decider's comment.
 * Rounds are append-only history; nothing here is ever removed.
 * Requests that predate rounds render an honest "no recorded history".
 */
export function ApprovalHistory(props: { state: State; approval: Approval }) {
  const { t } = useLang();
  const rounds = roundsOf(props.state, props.approval.id);
  const nameOf = (id: number | null) =>
    id != null ? (props.state.members.find((m) => m.id === id)?.name ?? "?") : "—";
  if (rounds.length === 0) {
    return (
      <p className="mt-1 text-xs text-[var(--dim)]">
        {t("ui.historyNone")}
        {props.approval.requestedById != null
          ? t("ui.historyRequestedBy", {
              name: nameOf(props.approval.requestedById),
              dt: fmtDateTime(props.approval.createdAt),
            })
          : ""}
      </p>
    );
  }
  return (
    <ul className="mt-2 space-y-2 border-l-2 border-[var(--border)] pl-3">
      {rounds.map((r) => (
        <li key={r.id} className="text-xs text-[var(--dim)]">
          <p>
            <span className="font-bold text-[var(--text)]">
              {rounds.length > 1 ? t("ui.roundSubmit", { n: r.round }) : t("ui.submit")}
            </span>
            {t("ui.colon")}
            {nameOf(r.submittedById)}
            {t("ui.dotSep")}
            {fmtDateTime(r.submittedAt)}
          </p>
          {r.comment ? (
            <p className="mt-0.5 whitespace-pre-wrap text-[var(--text)]">
              {t("common.quoted", { text: r.comment })}
            </p>
          ) : (
            <p className="mt-0.5">{t("ui.noSubmitComment")}</p>
          )}
          {r.decision ? (
            <>
              <p className="mt-1">
                <span
                  className={`font-bold ${r.decision === "approved" ? "text-[var(--ok)]" : "text-[var(--danger)]"}`}
                >
                  {r.decision === "approved"
                    ? t("ui.decisionApproved")
                    : t("ui.decisionRejected")}
                </span>
                {t("ui.colon")}
                {nameOf(r.decidedById)}
                {t("ui.dotSep")}
                {fmtDateTime(r.decidedAt)}
              </p>
              {r.decisionComment ? (
                <p className="mt-0.5 whitespace-pre-wrap text-[var(--text)]">
                  {t("common.quoted", { text: r.decisionComment })}
                </p>
              ) : (
                <p className="mt-0.5">{t("ui.noDecisionComment")}</p>
              )}
            </>
          ) : (
            <p className="mt-1">{t("ui.awaitingDecision")}</p>
          )}
        </li>
      ))}
    </ul>
  );
}

export function AlertsBanner(props: { alerts: Alert[] }) {
  const { t } = useLang();
  if (props.alerts.length === 0) return null;
  return (
    <div className="mt-4 rounded-[var(--radius)] border border-[var(--danger)] bg-[var(--surface)] p-3">
      <p className="text-sm font-bold text-[var(--danger)]">{t("ui.alertsTitle")}</p>
      <ul className="mt-1 list-disc pl-5 text-sm text-[var(--text)]">
        {props.alerts.map((a) => (
          <li key={a.id}>{a.text}</li>
        ))}
      </ul>
    </div>
  );
}

export function InterruptionRateLine(props: { tasks: Task[]; month: string }) {
  const { t } = useLang();
  const stats = interruptionStats(props.tasks, props.month);
  return (
    <p className="mt-1 text-xs text-[var(--dim)]">
      {stats.rate == null
        ? t("common.interruptionRateNone", { month: stats.month })
        : t("common.interruptionRate", {
            month: stats.month,
            pct: Math.round(stats.rate * 100),
            inter: fmtB(stats.interruptionActual),
            total: fmtB(stats.totalActual),
          })}
    </p>
  );
}

export function EvmPanel(props: { state: State; projectId: number }) {
  const { t } = useLang();
  const evm = projectEvm(props.state.tasks, props.projectId, todayStr());
  const loe = props.state.uncertainWorks.filter(
    (u) => u.projectId === props.projectId && u.status === "active",
  );
  const loeBudget = loe.reduce((s, u) => s + u.budget, 0);
  const loeConsumed = loe.reduce((s, u) => s + u.consumed, 0);
  const cells: Array<{ label: string; value: string; hint?: string }> = [
    { label: t("ui.evmBac"), value: fmtB(evm.bac) },
    { label: t("ui.evmPv"), value: fmtB(evm.pv) },
    { label: t("ui.evmEv"), value: fmtB(evm.ev) },
    { label: t("ui.evmAc"), value: fmtB(evm.ac) },
    {
      label: t("ui.evmSpi"),
      value: fmtRatio(evm.spi),
      hint: evm.spi != null && evm.spi < 1 ? t("ui.spiBehind") : undefined,
    },
    {
      label: t("ui.evmCpi"),
      value: fmtRatio(evm.cpi),
      hint: evm.cpi != null && evm.cpi < 1 ? t("ui.cpiOver") : undefined,
    },
  ];
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {cells.map((c) => (
          <div
            key={c.label}
            className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] p-3"
          >
            <p className="text-xs text-[var(--dim)]">{c.label}</p>
            <p className="num mt-1 text-2xl font-bold text-[var(--text)]">{c.value}</p>
            {c.hint ? <p className="text-xs text-[var(--danger)]">{c.hint}</p> : null}
          </div>
        ))}
      </div>
      <p className="mt-2 text-xs text-[var(--dim)]">
        {t("ui.evmNote", { total: evm.taskCount, done: evm.doneCount })}
        {loe.length > 0
          ? t("ui.evmLoeNote", { budget: fmtB(loeBudget), consumed: fmtB(loeConsumed) })
          : ""}
      </p>
      <InterruptionRateLine
        tasks={props.state.tasks.filter((x) => x.projectId === props.projectId)}
        month={todayStr().slice(0, 7)}
      />
      <ReworkRateLine state={props.state} projectId={props.projectId} />
    </div>
  );
}

/* ---------------- Skills / forecast / rework / approval age ---------------- */

/** Free-form skill tag input (comma-separated text; parsed on submit). */
export function SkillsInput(props: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  name?: string;
}) {
  const { t } = useLang();
  return (
    <label className="block">
      <span className="text-xs text-[var(--dim)]">{props.label}</span>
      <input
        name={props.name}
        aria-label={props.label}
        className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value)}
        placeholder={t("common.skillsPh")}
      />
    </label>
  );
}

/** Held-skill tags of a member, as one badge. Nothing when empty. */
export function SkillTagsBadge(props: { skills: string[] }) {
  const { t } = useLang();
  if (props.skills.length === 0) return null;
  return (
    <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--dim)]">
      {t("common.skillTags", { tags: props.skills.join(", ") })}
    </span>
  );
}

/**
 * How a task's required skills match the pulling member's held skills:
 * full match / partial (with what's missing). Nothing when the task
 * requires no skill or nothing matches — ordering already reflects it,
 * and choice stays free either way.
 */
export function SkillMatchBadge(props: { required: string[]; held: string[] }) {
  const { t } = useLang();
  const m = skillMatch(props.required, props.held);
  if (m.total === 0 || m.matched === 0) return null;
  return (
    <span className="ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
      {m.matched === m.total
        ? t("common.skillMatchFull")
        : t("common.skillMatchPartial", { missing: m.missing.join(", ") })}
    </span>
  );
}

/**
 * Due-date forecast for one pack: landing date, signed difference to
 * the due date (red when negative), and the calculation basis.
 */
export function ForecastLine(props: { state: State; group: Group }) {
  const { t } = useLang();
  const f = packForecast(props.state, props.group, todayStr());
  if (f.complete) {
    return <p className="mt-1 text-xs text-[var(--dim)]">{t("common.forecastDone")}</p>;
  }
  if (f.landingDate == null || f.workingDays == null) {
    return (
      <p className="mt-1 text-xs font-bold text-[var(--danger)]">
        {t("common.forecastNoCapacity")}
      </p>
    );
  }
  const late = f.diffDays != null && f.diffDays < 0;
  const diffText =
    f.diffDays == null ? "" : f.diffDays > 0 ? `+${f.diffDays}` : String(f.diffDays);
  return (
    <div className="mt-1">
      <p className={`num text-sm ${late ? "font-bold text-[var(--danger)]" : "text-[var(--text)]"}`}>
        {f.dueDate != null
          ? t("common.forecastLine", { date: f.landingDate, diff: diffText })
          : t("common.forecastNoDue", { date: f.landingDate })}
      </p>
      <p className="num text-xs text-[var(--dim)]">
        {t("common.forecastBasis", {
          remaining: fmtB(f.remaining),
          task: fmtB(f.taskRemaining),
          unbroken: fmtB(f.unbroken),
          daily: fmtB(f.dailyCapacity),
          members: f.memberCount,
          days: f.workingDays,
        })}
      </p>
    </div>
  );
}

/** Rework rate (rework actuals / total actuals) for a project or pack. */
export function ReworkRateLine(props: {
  state: State;
  projectId: number;
  groupId?: number;
}) {
  const { t } = useLang();
  const stats = reworkStats(props.state, {
    projectId: props.projectId,
    groupId: props.groupId,
  });
  return (
    <p className="num mt-1 text-xs text-[var(--dim)]">
      {stats.rate == null
        ? t("common.reworkRateNone")
        : t("common.reworkRate", {
            pct: Math.round(stats.rate * 100),
            rework: fmtB(stats.reworkActual),
            total: fmtB(stats.totalActual),
            n: stats.count,
          })}
    </p>
  );
}

/** Rework records against one task; leaders can delete a mis-record. */
export function ReworkLines(props: {
  state: State;
  taskId: number;
  canDelete?: boolean;
}) {
  const { t } = useLang();
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteRework({ id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["state"] }),
    onError: (e) => setErr(e.message),
  });
  const records = reworkOfTask(props.state, props.taskId);
  if (records.length === 0) return null;
  return (
    <div className="mt-1">
      <ul className="space-y-0.5">
        {records.map((r) => (
          <li key={r.id} className="num text-xs text-[var(--danger)]">
            {t("common.reworkLine", {
              actual: fmtB(r.actual),
              date: r.date,
              reason: r.reason,
            })}
            {props.canDelete ? (
              <button
                type="button"
                aria-label={`${t("common.delete")}: ${r.reason}`}
                className="ml-2 min-h-[44px] px-2 text-xs text-[var(--danger)] underline"
                disabled={del.isPending}
                onClick={() => del.mutate(r.id)}
              >
                {t("common.delete")}
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      <ErrText text={err} />
    </div>
  );
}

/**
 * Records rework against a completed task: pick the original task,
 * give the reason it came back and the actual buckets. Scope:
 * projectId limits the task list to one project; onlyMine limits it
 * to tasks the member completed themselves.
 */
export function ReworkRecordForm(props: {
  state: State;
  memberId: number;
  projectId?: number;
  onlyMine?: boolean;
  date?: string;
}) {
  const { t } = useLang();
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [taskId, setTaskId] = useState("");
  const [reason, setReason] = useState("");
  const [actual, setActual] = useState("0.5");
  const doneTasks = props.state.tasks
    .filter(
      (x) =>
        x.status === "done" &&
        !x.interruption &&
        (props.projectId === undefined || x.projectId === props.projectId) &&
        (!props.onlyMine || x.assigneeId === props.memberId),
    )
    .slice()
    .reverse();
  const record = useMutation({
    mutationFn: async () =>
      await api.recordRework({
        taskId: Number(taskId),
        reason: reason.trim(),
        actual: Number(actual),
        date: props.date ?? todayStr(),
        memberId: props.memberId,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["state"] });
      setReason("");
      setMsg(t("common.reworkRecorded"));
    },
    onError: (e) => setErr(e.message),
  });
  if (doneTasks.length === 0) {
    return <p className="mt-1 text-sm text-[var(--dim)]">{t("common.reworkNone")}</p>;
  }
  return (
    <div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block col-span-2">
          <span className="text-xs text-[var(--dim)]">{t("common.reworkTask")}</span>
          <select
            {...FIELDS.recordRework.taskId}
            aria-label={t("common.reworkTask")}
            className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={taskId}
            onChange={(e) => setTaskId(e.target.value)}
          >
            <option value="">{t("common.none")}</option>
            {doneTasks.map((x) => (
              <option key={x.id} value={String(x.id)}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{t("common.reworkReason")}</span>
          <input
            {...FIELDS.recordRework.reason}
            aria-label={t("common.reworkReason")}
            className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("common.reworkReasonPh")}
          />
        </label>
        <BucketSelect
          label={t("common.reworkActual")}
          value={actual}
          onChange={setActual}
          options={[0.5, 1, 1.5, 2, 2.5, 3]}
        />
      </div>
      {msg ? <p className="mt-2 text-sm text-[var(--ok)]">{msg}</p> : null}
      <ErrText text={err} />
      <button
        type="button"
        className="mt-2 min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
        disabled={!taskId || !reason.trim() || record.isPending}
        onClick={() => {
          setMsg(null);
          record.mutate();
        }}
      >
        {t("common.reworkRecord")}
      </button>
    </div>
  );
}

/**
 * Days an approval request has been waiting for a decision; red after
 * 3 days (same threshold as the alert). Nothing when not pending.
 */
export function ApprovalWaitingBadge(props: { state: State; approval: Approval }) {
  const { t } = useLang();
  const days = approvalPendingDays(props.state, props.approval, todayStr());
  if (days == null) return null;
  return (
    <span
      className={`ml-1 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
        days > 3 ? "text-[var(--danger)]" : "text-[var(--dim)]"
      }`}
    >
      {t("common.approvalWaiting", { days })}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Gantt-form lightning line (稲妻線).                                 */
/* Rows on the vertical axis, dates on the horizontal axis. Each row   */
/* shows its planned bar with the progress (as of the reference date)  */
/* filled in; the progress points are joined by a zigzag line. Points  */
/* left of the reference line = behind, right = ahead.                 */
/* ------------------------------------------------------------------ */

const GANTT_ROW_H = 42;
const GANTT_AXIS_H = 20;

export function progressStatusColor(status: ProgressStatus): string {
  switch (status) {
    case "behind":
      return "var(--danger)";
    case "ahead":
    case "done":
      return "var(--ok)";
    case "future":
      return "var(--dim)";
    default:
      return "var(--accent)";
  }
}

export function GanttProgressChart(props: {
  rows: GanttRow[];
  refDate: string;
  onRefDateChange: (d: string) => void;
  emptyText: string;
  /** Hide the built-in date control when the parent renders a shared one. */
  hideDateControl?: boolean;
  /** Working-calendar overrides; non-working days get a shaded column. */
  calendarDays?: CalendarDay[];
}) {
  const { t } = useLang();
  const { rows, refDate } = props;
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const labelW = width > 0 ? Math.max(96, Math.min(176, Math.round(width * 0.34))) : 120;
  const plotW = Math.max(120, width - labelW);

  let minDay = dayNumber(refDate);
  let maxDay = dayNumber(refDate);
  for (const r of rows) {
    if (r.planStart) minDay = Math.min(minDay, dayNumber(r.planStart));
    if (r.planEnd) maxDay = Math.max(maxDay, dayNumber(r.planEnd));
    if (r.moment != null) {
      // Points are anchored at the reference date and can land outside
      // the planned bars (early finishes shift right of the line).
      minDay = Math.min(minDay, Math.floor(r.moment));
      maxDay = Math.max(maxDay, Math.ceil(r.moment));
    }
  }
  const startDay = minDay - 1;
  const endDay = maxDay + 2;
  const span = Math.max(1, endDay - startDay);
  const x = (dayFloat: number) => ((dayFloat - startDay) / span) * plotW;
  const baseDate = shiftDate(refDate, startDay - dayNumber(refDate));
  const tickStep = Math.max(1, Math.ceil(span / 6));
  const ticks: number[] = [];
  for (let d = Math.ceil(startDay); d < endDay; d += tickStep) ticks.push(d);
  const refX = x(dayNumber(refDate) + 1);
  const rowsH = rows.length * GANTT_ROW_H;
  const calDays = props.calendarDays ?? [];
  const allDays: number[] = [];
  for (let d = Math.ceil(startDay); d < endDay; d += 1) allDays.push(d);
  const isNonWorking = (dayFloat: number) => {
    const kind = dayKind(calDays, shiftDate(baseDate, dayFloat - startDay));
    return kind === "holiday" || kind === "dayoff" || kind === "weekend";
  };
  const linePoints = rows
    .map((r, i) =>
      r.moment != null ? `${x(r.moment)},${i * GANTT_ROW_H + GANTT_ROW_H / 2}` : null,
    )
    .filter((p): p is string => p != null)
    .join(" ");

  return (
    <div>
      {props.hideDateControl ? null : (
        <div className="flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="text-xs text-[var(--dim)]">{t("common.refDate")}</span>
            <input
              aria-label={t("common.refDateAria")}
              type="date"
              className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              value={refDate}
              onChange={(e) => {
                if (e.target.value) props.onRefDateChange(e.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
            onClick={() => props.onRefDateChange(todayStr())}
          >
            {t("common.backToToday")}
          </button>
          <p className="text-xs text-[var(--dim)]">{t("ui.ganttHint")}</p>
        </div>
      )}
      {rows.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--dim)]">{props.emptyText}</p>
      ) : (
        <div ref={wrapRef} className="mt-2">
          <div className="relative" style={{ marginLeft: labelW, height: GANTT_AXIS_H }}>
            {width > 0
              ? ticks
                  // Keep tick labels clear of the reference-date label.
                  .filter((d) => Math.abs(x(d) - refX) > 40)
                  .map((d) => (
                    <span
                      key={d}
                      className="num absolute top-0 text-[10px] text-[var(--dim)]"
                      style={{
                        left: x(d),
                        transform: "translateX(2px)",
                        color: isNonWorking(d) ? "var(--danger)" : undefined,
                        fontWeight: isNonWorking(d) ? 700 : undefined,
                      }}
                    >
                      {shiftDate(baseDate, d - startDay).slice(5).replace("-", "/")}
                    </span>
                  ))
              : null}
            {width > 0 ? (
              <span
                className="num absolute top-0 text-[10px] font-bold text-[var(--danger)]"
                style={{ left: refX, transform: "translateX(2px)" }}
              >
                {t("ui.ganttRefLabel", { date: refDate.slice(5).replace("-", "/") })}
              </span>
            ) : null}
          </div>
          <div className="relative">
            {width > 0 ? (
              <svg
                className="pointer-events-none absolute top-0"
                style={{ left: labelW }}
                width={plotW}
                height={rowsH}
                viewBox={`0 0 ${plotW} ${rowsH}`}
                aria-hidden="true"
              >
                {allDays
                  .filter((d) => isNonWorking(d))
                  .map((d) => (
                    <rect
                      key={d}
                      x={x(d)}
                      y={0}
                      width={Math.max(1, x(d + 1) - x(d))}
                      height={rowsH}
                      fill="var(--surface-alt)"
                      opacity={0.6}
                    />
                  ))}
              </svg>
            ) : null}
            {rows.map((r) => (
              <div
                key={r.key}
                className="relative flex items-center border-t border-[var(--border)]"
                style={{ height: GANTT_ROW_H }}
              >
                <div className="shrink-0 overflow-hidden pr-2" style={{ width: labelW }}>
                  <p className="truncate text-sm text-[var(--text)]">{r.label}</p>
                  <p className="num truncate text-[11px] text-[var(--dim)]">
                    <span className="font-bold" style={{ color: progressStatusColor(r.status) }}>
                      {progressStatusLabels()[r.status]}
                    </span>
                    {t("ui.ganttSep")}
                    {r.sub}
                  </p>
                </div>
                <div className="relative h-full flex-1">
                  {r.planStart && r.planEnd && width > 0 ? (
                    <div
                      className="absolute overflow-hidden rounded-sm border border-[var(--border)] bg-[var(--surface-alt)]"
                      style={{
                        left: x(dayNumber(r.planStart)),
                        width: Math.max(
                          3,
                          x(dayNumber(r.planEnd) + 1) - x(dayNumber(r.planStart)),
                        ),
                        top: GANTT_ROW_H / 2 - 8,
                        height: 16,
                      }}
                    >
                      <div
                        className="h-full"
                        style={{
                          width: `${Math.round(r.progress * 100)}%`,
                          background: progressStatusColor(r.status),
                          opacity: 0.8,
                        }}
                      />
                    </div>
                  ) : null}
                </div>
              </div>
            ))}
            {width > 0 ? (
              <svg
                className="pointer-events-none absolute top-0"
                style={{ left: labelW }}
                width={plotW}
                height={rowsH}
                viewBox={`0 0 ${plotW} ${rowsH}`}
                aria-hidden="true"
              >
                {ticks.map((d) => (
                  <line
                    key={d}
                    x1={x(d)}
                    x2={x(d)}
                    y1={0}
                    y2={rowsH}
                    stroke="var(--border)"
                    strokeDasharray="2 3"
                  />
                ))}
                <line
                  x1={refX}
                  x2={refX}
                  y1={0}
                  y2={rowsH}
                  stroke="var(--danger)"
                  strokeWidth={1.5}
                  strokeDasharray="5 3"
                />
                {linePoints ? (
                  <polyline
                    points={linePoints}
                    fill="none"
                    stroke="var(--accent-ink)"
                    strokeWidth={2}
                  />
                ) : null}
                {rows.map((r, i) =>
                  r.moment != null ? (
                    <circle
                      key={r.key}
                      cx={x(r.moment)}
                      cy={i * GANTT_ROW_H + GANTT_ROW_H / 2}
                      r={4}
                      fill={progressStatusColor(r.status)}
                      stroke="var(--surface)"
                      strokeWidth={1.5}
                    />
                  ) : null,
                )}
              </svg>
            ) : null}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">
            {t("ui.ganttLegend1")}
            <span className="font-bold" style={{ color: "var(--danger)" }}>
              {t("ui.ganttLegendBehind")}
            </span>
            {t("ui.ganttLegendLeft")}
            <span className="font-bold" style={{ color: "var(--ok)" }}>
              {t("ui.ganttLegendAhead")}
            </span>
            {t("ui.ganttLegendRight")}
            <span className="font-bold" style={{ color: "var(--accent)" }}>
              {t("ui.ganttLegendOnTrack")}
            </span>
            <span className="font-bold" style={{ color: "var(--dim)" }}>
              {t("ui.ganttLegendFuture")}
            </span>
            {t("ui.ganttLegendTail")}
          </p>
        </div>
      )}
    </div>
  );
}

export function AccuracyChart(props: { state: State; memberId: number }) {
  const { t } = useLang();
  const points = memberAccuracy(props.state.tasks, props.memberId);
  const [showList, setShowList] = useState(false);
  if (points.length === 0) {
    return <p className="text-sm text-[var(--dim)]">{t("ui.accEmpty")}</p>;
  }
  const avg = points.reduce((s, p) => s + p.ratio, 0) / points.length;
  return (
    <div>
      <p className="text-sm text-[var(--text)]">
        {t("ui.accSummary", { n: points.length, avg: avg.toFixed(2) })}
      </p>
      <div className="mt-2 h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={30} />
            <YAxis tick={{ fontSize: 11 }} domain={[0, "auto"]} />
            <Tooltip
              formatter={(value: unknown) => [
                t("ui.accTimes", { v: Number(value).toFixed(2) }),
                t("ui.accTooltipName"),
              ]}
              labelFormatter={(label: unknown, payload: unknown) => {
                const p = (payload as Array<{ payload?: { title?: string } }>)[0]?.payload;
                return `${String(label)} ${p?.title ?? ""}`;
              }}
            />
            <ReferenceLine y={1} stroke="var(--dim)" strokeDasharray="4 4" />
            <Line type="monotone" dataKey="ratio" stroke="var(--accent)" strokeWidth={2.5} dot />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <button
        type="button"
        className="mt-1 text-sm text-[var(--accent-ink)] underline"
        onClick={() => setShowList((v) => !v)}
      >
        {showList ? t("ui.accHide") : t("ui.accShow")}
      </button>
      {showList ? (
        <ul className="mt-1 space-y-1">
          {points.map((p, i) => (
            <li key={i} className="text-sm text-[var(--text)]">
              <span className="num text-[var(--dim)]">{p.date}</span> {p.title}
              {t("ui.colon")}
              <span className="num">{t("ui.accTimes", { v: p.ratio.toFixed(2) })}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/* ---------------- LOE graduation ---------------- */

/**
 * One-line link shown on a task that an LOE item graduated into:
 * 「LOE「…」から卒業」 plus the finding, when present.
 */
export function GraduatedFromLine(props: { state: State; taskId: number }) {
  const { t } = useLang();
  const u = graduatedFrom(props.state, props.taskId);
  if (!u) return null;
  return (
    <p className="mt-1 break-words rounded-md bg-[var(--surface-alt)] px-2 py-1 text-xs text-[var(--text)]">
      {t("loe.graduatedFrom", { title: u.title })}
      {u.finding ? ` — ${t("loe.findingLine", { text: u.finding })}` : ""}
    </p>
  );
}

const LOE_BTN =
  "min-h-[44px] rounded-md border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]";
const LOE_BTN_PRIMARY =
  "min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50";
const LOE_INPUT =
  "mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]";

/**
 * Graduate / extend / quit panel for one uncertain work (LOE) item.
 *
 * The tool only provides the trigger: when consumption reaches the
 * budget the panel opens by itself and asks for a decision (the
 * budget never extends on its own), and the graduation guideposts
 * are shown as examples, never enforced. Graduating/quitting is
 * open to the leader and the assignee; extending the budget is the
 * leader's call (like a pack frame change). Closed items show the
 * finding, the converted task, the handed-back budget and the
 * decision history instead.
 */
export function UncertainDecision(props: {
  state: State;
  uncertain: Uncertain;
  /** Logged-in member id, recorded as the decision actor. */
  meId: number;
  isLeader: boolean;
}) {
  const { t } = useLang();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["state"] });
  const u = props.uncertain;
  const reached = uncertainBudgetReached(u);
  const remaining = uncertainRemaining(u);
  const events = uncertainEventsOf(props.state, u.id);
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"graduate" | "extend" | "quit" | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [finding, setFinding] = useState("");
  const [taskTitle, setTaskTitle] = useState(u.title);
  const [volume, setVolume] = useState("medium");
  const [difficulty, setDifficulty] = useState("medium");
  const [pre, setPre] = useState("0.5");
  const [add, setAdd] = useState("1");

  const onDone = () => {
    refresh();
    setMode(null);
    setOpen(false);
    setErr(null);
  };
  const graduate = useMutation({
    mutationFn: async () =>
      await api.graduateUncertain({
        id: u.id,
        finding: finding.trim(),
        taskTitle: taskTitle.trim(),
        volume: volume as Task["volume"],
        difficulty: difficulty as Task["difficulty"],
        preEstimate: Number(pre),
        actorId: props.meId > 0 ? props.meId : null,
      }),
    onSuccess: onDone,
    onError: (e) => setErr(e.message),
  });
  const extend = useMutation({
    mutationFn: async () =>
      await api.extendUncertain({ id: u.id, add: Number(add), actorId: props.meId > 0 ? props.meId : null }),
    onSuccess: onDone,
    onError: (e) => setErr(e.message),
  });
  const quit = useMutation({
    mutationFn: async () =>
      await api.quitUncertain({
        id: u.id,
        finding: finding.trim() === "" ? null : finding.trim(),
        actorId: props.meId > 0 ? props.meId : null,
      }),
    onSuccess: onDone,
    onError: (e) => setErr(e.message),
  });
  const pending = graduate.isPending || extend.isPending || quit.isPending;

  const actorName = (actorId: number | null) =>
    actorId != null
      ? (props.state.members.find((m) => m.id === actorId)?.name ?? t("loe.unknownActor"))
      : t("loe.unknownActor");
  const history =
    events.length > 0 ? (
      <details className="mt-2">
        <summary className="flex min-h-[44px] cursor-pointer items-center text-xs text-[var(--dim)]">
          {t("loe.history", { count: events.length })}
        </summary>
        <ul className="space-y-1">
          {events.map((e) => (
            <li key={e.id} className="break-words text-xs text-[var(--dim)]">
              {e.kind === "extended"
                ? t("loe.historyExtended", {
                    when: fmtDateTime(e.createdAt),
                    name: actorName(e.actorId),
                    amount: fmtB(e.amount),
                    budget: fmtB(e.budgetAfter),
                  })
                : e.kind === "graduated"
                  ? t("loe.historyGraduated", {
                      when: fmtDateTime(e.createdAt),
                      name: actorName(e.actorId),
                      amount: fmtB(e.amount),
                    })
                  : t("loe.historyQuit", {
                      when: fmtDateTime(e.createdAt),
                      name: actorName(e.actorId),
                      amount: fmtB(e.amount),
                    })}
              {e.finding ? ` — ${t("loe.findingLine", { text: e.finding })}` : ""}
            </li>
          ))}
        </ul>
      </details>
    ) : null;

  if (u.status !== "active") {
    const converted =
      u.convertedTaskId != null
        ? props.state.tasks.find((x) => x.id === u.convertedTaskId)
        : undefined;
    return (
      <div className="mt-1">
        <p className="text-xs font-bold text-[var(--dim)]">
          {u.status === "converted" ? t("loe.statusGraduated") : t("loe.statusQuit")}
          {u.returnedBudget != null
            ? ` — ${t("loe.returnedLine", { v: fmtB(u.returnedBudget) })}`
            : ""}
        </p>
        {u.finding ? (
          <p className="mt-1 break-words rounded-md bg-[var(--surface-alt)] px-2 py-1 text-xs text-[var(--text)]">
            {t("loe.findingLine", { text: u.finding })}
          </p>
        ) : null}
        {converted ? (
          <p className="mt-1 text-xs text-[var(--dim)]">
            {t("loe.convertedTo", { title: converted.title })}
          </p>
        ) : null}
        {history}
      </div>
    );
  }

  const showPanel = open || reached;
  const group =
    u.groupId != null ? props.state.groups.find((g) => g.id === u.groupId) : undefined;
  const returnedNote =
    remaining > 0
      ? t("loe.returnedWill", { v: fmtB(remaining) })
      : t("loe.returnedNone");
  const modeBtn = (m: "graduate" | "extend" | "quit", label: string) => (
    <button
      type="button"
      aria-pressed={mode === m}
      className={`${LOE_BTN} ${mode === m ? "bg-[var(--surface-alt)] font-bold" : ""}`}
      onClick={() => {
        setMode(mode === m ? null : m);
        setErr(null);
      }}
    >
      {label}
    </button>
  );

  return (
    <div className="mt-1">
      {!showPanel ? (
        <button
          type="button"
          className={LOE_BTN}
          aria-expanded={false}
          onClick={() => setOpen(true)}
        >
          {t("loe.decideToggle")}
        </button>
      ) : (
        <div className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-2">
          {reached ? (
            <div role="alert" className="rounded-md bg-[var(--surface-alt)] px-2 py-1.5">
              <p className="text-sm font-bold text-[var(--danger)]">{t("loe.reachedTitle")}</p>
              <p className="text-xs text-[var(--text)]">{t("loe.reachedNote")}</p>
            </div>
          ) : null}
          <p className="mt-2 text-xs font-bold text-[var(--text)]">{t("loe.criteriaTitle")}</p>
          <ul className="list-disc pl-5 text-xs text-[var(--text)]">
            <li>{t("loe.criteria1")}</li>
            <li>{t("loe.criteria2")}</li>
            <li>{t("loe.criteria3")}</li>
          </ul>
          <p className="mt-1 text-xs text-[var(--dim)]">{t("loe.criteriaNote")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {modeBtn("graduate", t("loe.graduate"))}
            {props.isLeader ? modeBtn("extend", t("loe.extend")) : null}
            {modeBtn("quit", t("loe.quit"))}
            {!reached ? (
              <button type="button" className={LOE_BTN} onClick={() => setOpen(false)}>
                {t("loe.close")}
              </button>
            ) : null}
          </div>
          {!props.isLeader ? (
            <p className="mt-1 text-xs text-[var(--dim)]">{t("loe.extendLeaderOnly")}</p>
          ) : null}

          {mode === "graduate" ? (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="text-xs text-[var(--dim)]">{t("loe.finding")}</span>
                <input
                  {...FIELDS.graduateUncertain.finding}
                  aria-label={t("loe.finding")}
                  className={LOE_INPUT}
                  value={finding}
                  placeholder={t("loe.findingPh")}
                  onChange={(e) => setFinding(e.target.value)}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-xs text-[var(--dim)]">{t("loe.taskTitle")}</span>
                <input
                  {...FIELDS.graduateUncertain.taskTitle}
                  aria-label={t("loe.taskTitle")}
                  className={LOE_INPUT}
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
              </label>
              <VolumeDifficultySelects
                volume={volume}
                difficulty={difficulty}
                onVolume={setVolume}
                onDifficulty={setDifficulty}
              />
              <BucketSelect
                label={t("common.initialEstimate")}
                value={pre}
                onChange={setPre}
                options={ESTIMATE_OPTIONS}
              />
              <p className="text-xs text-[var(--dim)] sm:col-span-2">
                {group
                  ? t("loe.taskGoesToPack", { name: group.name })
                  : t("loe.taskGoesToPool")}{" "}
                {returnedNote}
              </p>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  className={LOE_BTN_PRIMARY}
                  disabled={pending}
                  onClick={() => {
                    if (finding.trim() === "") {
                      setErr(t("loe.needFinding"));
                      return;
                    }
                    if (taskTitle.trim() === "") {
                      setErr(t("loe.needTaskTitle"));
                      return;
                    }
                    graduate.mutate();
                  }}
                >
                  {t("loe.graduateSubmit")}
                </button>
              </div>
            </div>
          ) : null}

          {mode === "extend" && props.isLeader ? (
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <BucketSelect
                label={t("loe.extendAmount")}
                value={add}
                onChange={setAdd}
                options={BUDGET_OPTIONS}
              />
              <p className="self-end text-xs text-[var(--dim)]">
                {t("loe.extendNote", {
                  budget: fmtB(u.budget),
                  next: fmtB(u.budget + Number(add)),
                })}
              </p>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  className={LOE_BTN_PRIMARY}
                  disabled={pending}
                  onClick={() => extend.mutate()}
                >
                  {t("loe.extendSubmit")}
                </button>
              </div>
            </div>
          ) : null}

          {mode === "quit" ? (
            <div className="mt-2 grid grid-cols-1 gap-2">
              <label className="block">
                <span className="text-xs text-[var(--dim)]">{t("loe.findingOptional")}</span>
                <input
                  {...FIELDS.quitUncertain.finding}
                  aria-label={t("loe.findingOptional")}
                  className={LOE_INPUT}
                  value={finding}
                  placeholder={t("loe.findingPh")}
                  onChange={(e) => setFinding(e.target.value)}
                />
              </label>
              <p className="text-xs text-[var(--dim)]">
                {t("loe.quitNote")} {returnedNote}
              </p>
              <div>
                <button
                  type="button"
                  className={LOE_BTN_PRIMARY}
                  disabled={pending}
                  onClick={() => quit.mutate()}
                >
                  {t("loe.quitSubmit")}
                </button>
              </div>
            </div>
          ) : null}
          <ErrText text={err} />
        </div>
      )}
      {history}
    </div>
  );
}
