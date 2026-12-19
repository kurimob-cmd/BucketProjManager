// Member view: my day bucket. Pull tasks in, re-estimate, record actuals,
// close unfinished work with a linked follow-up, request additions.

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { useLang } from "./i18n";
import {
approvalStatusLabels,
dayKindLabels,
capacityFor,
dayKind,
dayUsed,
fmtB,
isWorkingDay,
orderPoolForPull,
parseSkillsInput,
taskReadiness,
shiftDate,
todayStr,
weekDates,
weekdayShort,
type Approval,
type Member,
type State,
type Task,
} from "./lib";
import {
ACTUAL_OPTIONS,
AccuracyChart,
ApprovalHistory,
ApprovalWaitingBadge,
BUDGET_OPTIONS,
BucketSelect,
Card,
CriteriaText,
ESTIMATE_OPTIONS,
ErrText,
FIELDS,
GraduatedFromLine,
InterruptionRateLine,
PoolBadges,
REESTIMATE_OPTIONS,
ReworkRecordForm,
Section,
SkillMatchBadge,
SkillsInput,
TaskMeta,
TaskReadinessBadge,
UncertainDecision,
WaitingBadge,
VolumeDifficultySelects,
} from "./ui";

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["state"] });
}

function MyTaskRow(props: { state: State; task: Task; date: string }) {
  const { t: tr } = useLang();
  const refresh = useRefresh();
  const t = props.task;
  const [err, setErr] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const [actual, setActual] = useState("0.5");
  const [closeActual, setCloseActual] = useState("0.5");
  const [followTitle, setFollowTitle] = useState(`${t.title}${tr("member.followSuffix")}`);
  const [followPre, setFollowPre] = useState(
    t.preEstimate != null ? String(t.preEstimate) : "0.5",
  );
  const [withFollow, setWithFollow] = useState(true);
  const [waitingOpen, setWaitingOpen] = useState(false);
  const [waitingFor, setWaitingFor] = useState("");
  const reEst = useMutation({
    mutationFn: async (v: number) => await api.setReEstimate({ taskId: t.id, reEstimate: v }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const complete = useMutation({
    mutationFn: async () =>
      await api.completeTask({ taskId: t.id, actual: Number(actual), date: props.date }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const close = useMutation({
    mutationFn: async () =>
      await api.closeTaskWithFollowUp({
        taskId: t.id,
        actual: Number(closeActual),
        date: props.date,
        followUpTitle: withFollow ? followTitle.trim() : null,
        followUpPreEstimate: withFollow ? Number(followPre) : null,
      }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const unassign = useMutation({
    mutationFn: async () => await api.unassignTask({ taskId: t.id }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const markWaiting = useMutation({
    mutationFn: async () =>
      await api.setTaskWaiting({
        taskId: t.id,
        waitingFor: waitingFor.trim(),
        date: props.date,
      }),
    onSuccess: () => {
      refresh();
      setWaitingOpen(false);
      setWaitingFor("");
    },
    onError: (e) => setErr(e.message),
  });
  const clearWaiting = useMutation({
    mutationFn: async () => await api.clearTaskWaiting({ taskId: t.id }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const project = props.state.projects.find((p) => p.id === t.projectId);
  const group = t.groupId != null ? props.state.groups.find((g) => g.id === t.groupId) : null;
  return (
    <li className="py-2">
      <p className="text-sm font-bold text-[var(--text)]">{t.title}</p>
      <p className="text-xs text-[var(--dim)]">
        {project?.name ?? ""}
        {group ? tr("member.groupFrag", { name: group.name }) : tr("member.poolFrag")}
      </p>
      <TaskMeta task={t} />
      <WaitingBadge task={t} />
      <CriteriaText
        label={t.completionCriteria ? tr("common.completionCriteriaLine", { text: t.completionCriteria }) : ""}
        text={t.completionCriteria}
      />
      <GraduatedFromLine state={props.state} taskId={t.id} />
      {t.status === "assigned" ? (
        <div className="mt-2 space-y-2">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-28">
              <BucketSelect
                label={tr("member.reEstimate")}
                value={t.reEstimate != null ? String(t.reEstimate) : "0.5"}
                onChange={(v) => reEst.mutate(Number(v))}
                options={REESTIMATE_OPTIONS}
              />
            </div>
            <div className="w-28">
              <BucketSelect
                label={tr("member.actual")}
                value={actual}
                onChange={setActual}
                options={ACTUAL_OPTIONS}
              />
            </div>
            <button
              type="button"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
              disabled={complete.isPending}
              onClick={() => complete.mutate()}
            >
              {tr("member.markDone")}
            </button>
            <button
              type="button"
              className="rounded-md border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
              onClick={() => setClosing((v) => !v)}
            >
              {tr("member.closeIncomplete")}
            </button>
            <button
              type="button"
              className="px-2 py-2 text-sm text-[var(--dim)] underline"
              onClick={() => unassign.mutate()}
            >
              {tr("member.returnToPool")}
            </button>
            {t.waitingSince != null ? (
              <button
                type="button"
                className="min-h-[44px] rounded-md border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                disabled={clearWaiting.isPending}
                onClick={() => clearWaiting.mutate()}
              >
                {tr("common.clearWaiting")}
              </button>
            ) : (
              <button
                type="button"
                className="min-h-[44px] rounded-md border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
                onClick={() => setWaitingOpen((v) => !v)}
              >
                {tr("common.markWaiting")}
              </button>
            )}
          </div>
          {waitingOpen && t.waitingSince == null ? (
            <div className="flex flex-wrap items-end gap-2 rounded-md bg-[var(--surface-alt)] p-2">
              <label className="block min-w-48 flex-1">
                <span className="text-xs text-[var(--dim)]">{tr("common.waitingFor")}</span>
                <input
                  {...FIELDS.setTaskWaiting.waitingFor}
                  aria-label={tr("common.waitingFor")}
                  className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                  value={waitingFor}
                  onChange={(e) => setWaitingFor(e.target.value)}
                  placeholder={tr("common.waitingForPh")}
                />
              </label>
              <button
                type="button"
                className="min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
                disabled={!waitingFor.trim() || markWaiting.isPending}
                onClick={() => markWaiting.mutate()}
              >
                {tr("common.markWaiting")}
              </button>
            </div>
          ) : null}
          {closing ? (
            <div className="rounded-md bg-[var(--surface-alt)] p-2">
              <p className="text-xs text-[var(--dim)]">{tr("member.closeNote")}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <BucketSelect
                  label={tr("member.todayActual")}
                  value={closeActual}
                  onChange={setCloseActual}
                  options={ACTUAL_OPTIONS}
                />
                <label className="flex items-end gap-2 pb-1 text-sm text-[var(--text)]">
                  <input
                    type="checkbox"
                    className="h-5 w-5"
                    checked={withFollow}
                    onChange={(e) => setWithFollow(e.target.checked)}
                  />
                  {tr("member.makeFollow")}
                </label>
                {withFollow ? (
                  <>
                    <label className="block">
                      <span className="text-xs text-[var(--dim)]">{tr("member.followName")}</span>
                      <input
                        {...FIELDS.closeTaskWithFollowUp.followUpTitle}
                        aria-label={tr("member.followName")}
                        className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                        value={followTitle}
                        onChange={(e) => setFollowTitle(e.target.value)}
                      />
                    </label>
                    <BucketSelect
                      label={tr("member.followInitial")}
                      value={followPre}
                      onChange={setFollowPre}
                      options={ESTIMATE_OPTIONS}
                    />
                  </>
                ) : null}
              </div>
              <button
                type="button"
                className="mt-2 rounded-md bg-[var(--danger)] px-4 py-2 text-sm font-bold text-[var(--on-danger)] disabled:opacity-50"
                disabled={close.isPending || (withFollow && !followTitle.trim())}
                onClick={() => close.mutate()}
              >
                {tr("member.closeWith")}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <ErrText text={err} />
    </li>
  );
}

function PoolRow(props: {
  state: State;
  task: Task;
  memberId: number;
  date: string;
  heldSkills: string[];
}) {
  const { t: tr } = useLang();
  const refresh = useRefresh();
  const t = props.task;
  const [err, setErr] = useState<string | null>(null);
  const [re, setRe] = useState(t.preEstimate != null ? String(t.preEstimate) : "0.5");
  const pull = useMutation({
    mutationFn: async () =>
      await api.pullTask({
        taskId: t.id,
        memberId: props.memberId,
        date: props.date,
        reEstimate: Number(re),
      }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const project = props.state.projects.find((p) => p.id === t.projectId);
  const group = t.groupId != null ? props.state.groups.find((g) => g.id === t.groupId) : null;
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="num text-xs text-[var(--dim)]">
          {tr("common.priority", { n: t.priority })}
        </span>
        <span className="text-sm text-[var(--text)]">{t.title}</span>
        <span className="text-xs text-[var(--dim)]">
          {project?.name ?? ""}
          {group ? tr("member.groupFrag", { name: group.name }) : ""}
        </span>
      </div>
      <TaskMeta task={t} />
      <SkillMatchBadge required={t.requiredSkills} held={props.heldSkills} />
      <TaskReadinessBadge state={props.state} task={t} />
      <WaitingBadge task={t} />
      <PoolBadges state={props.state} task={t} />
      <CriteriaText
        label={t.completionCriteria ? tr("common.completionCriteriaLine", { text: t.completionCriteria }) : ""}
        text={t.completionCriteria}
      />
      <GraduatedFromLine state={props.state} taskId={t.id} />
      <div className="mt-1 flex flex-wrap items-end gap-2">
        <div className="w-28">
          <BucketSelect
            label={tr("member.reEstimate")}
            value={re}
            onChange={setRe}
            options={REESTIMATE_OPTIONS}
          />
        </div>
        <button
          type="button"
          className="min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={
            pull.isPending ||
            t.waitingSince != null ||
            !taskReadiness(props.state, t).ready
          }
          onClick={() => pull.mutate()}
        >
          {tr("member.putInDay")}
        </button>
      </div>
      <ErrText text={err} />
    </li>
  );
}

/**
 * Resubmission form for a rejected request: the applicant edits the
 * content and comment, and the request returns to pending as a new
 * round — the rejection and its comment stay in the history.
 */
function ResubmitForm(props: { state: State; approval: Approval; me: Member }) {
  const { t } = useLang();
  const refresh = useRefresh();
  const a = props.approval;
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(a.title);
  const [volume, setVolume] = useState<string>(a.volume ?? "medium");
  const [difficulty, setDifficulty] = useState<string>(a.difficulty ?? "medium");
  const [buckets, setBuckets] = useState(a.buckets != null ? String(a.buckets) : "0.5");
  const [criteria, setCriteria] = useState(a.completionCriteria ?? "");
  const [skills, setSkills] = useState(a.requiredSkills.join(", "));
  const [comment, setComment] = useState("");
  const resubmit = useMutation({
    mutationFn: async () =>
      await api.resubmitApproval({
        id: a.id,
        title: title.trim(),
        volume: a.kind === "task" ? (volume as Task["volume"]) : null,
        difficulty: a.kind === "task" ? (difficulty as Task["difficulty"]) : null,
        buckets: Number(buckets),
        completionCriteria:
          a.kind === "task" ? (criteria.trim() === "" ? null : criteria.trim()) : null,
        requiredSkills: a.kind === "task" ? parseSkillsInput(skills) : null,
        comment: comment.trim() === "" ? null : comment.trim(),
        requestedById: props.me.id,
      }),
    onSuccess: () => {
      refresh();
      setOpen(false);
      setComment("");
    },
    onError: (e) => setErr(e.message),
  });
  if (!open) {
    return (
      <button
        type="button"
        className="mt-2 text-sm font-bold text-[var(--accent-ink)]"
        onClick={() => setOpen(true)}
      >
        {t("member.resubmitOpen")}
      </button>
    );
  }
  return (
    <div className="mt-2 rounded-md bg-[var(--surface-alt)] p-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="block col-span-2">
          <span className="text-xs text-[var(--dim)]">{t("common.titleLabel")}</span>
          <input
            {...FIELDS.resubmitApproval.title}
            aria-label={t("member.resubmitTitleAria")}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {a.kind === "task" ? (
          <VolumeDifficultySelects
            volume={volume}
            difficulty={difficulty}
            onVolume={setVolume}
            onDifficulty={setDifficulty}
          />
        ) : null}
        <BucketSelect
          label={a.kind === "task" ? t("member.requestedInitial") : t("common.budgetMax")}
          value={buckets}
          onChange={setBuckets}
          options={a.kind === "task" ? ESTIMATE_OPTIONS : BUDGET_OPTIONS}
        />
        {a.kind === "task" ? (
          <div className="col-span-2">
            <SkillsInput
              label={t("common.requiredSkills")}
              value={skills}
              onChange={setSkills}
              name={FIELDS.resubmitApproval.requiredSkills.name}
            />
          </div>
        ) : null}
        {a.kind === "task" ? (
          <label className="block col-span-2">
            <span className="text-xs text-[var(--dim)]">{t("common.completionCriteria")}</span>
            <textarea
              {...FIELDS.resubmitApproval.completionCriteria}
              aria-label={t("common.completionCriteriaAria")}
              className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              rows={2}
              value={criteria}
              onChange={(e) => setCriteria(e.target.value)}
              placeholder={t("common.completionCriteriaPh")}
            />
          </label>
        ) : null}
        <label className="block col-span-2">
          <span className="text-xs text-[var(--dim)]">{t("member.resubmitComment")}</span>
          <textarea
            {...FIELDS.resubmitApproval.comment}
            aria-label={t("member.resubmitCommentAria")}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            rows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={t("member.resubmitCommentPh")}
          />
        </label>
      </div>
      <ErrText text={err} />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={!title.trim() || resubmit.isPending}
          onClick={() => {
            if (!title.trim()) {
              setErr(t("common.enterTitle"));
              return;
            }
            resubmit.mutate();
          }}
        >
          {t("member.resubmit")}
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-3 py-2 text-sm text-[var(--text)]"
          onClick={() => setOpen(false)}
        >
          {t("common.cancel")}
        </button>
      </div>
    </div>
  );
}

export function MyBucketView(props: { state: State; me: Member }) {
  const { t } = useLang();
  const isLeader = props.me.role === "leader";
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [date, setDate] = useState(todayStr());
  const capacity = capacityFor(props.state, props.me.id, date);
  const myTasks = props.state.tasks
    .filter((t) => t.assigneeId === props.me.id && t.plannedDate === date)
    .sort((a, b) => a.id - b.id);
  const used = dayUsed(props.state, props.me.id, date);
  const fillPct = capacity > 0 ? Math.min(100, Math.round((used / capacity) * 100)) : 0;
  const pool = orderPoolForPull(
    props.state,
    props.state.tasks.filter((t) => t.status === "pool"),
    todayStr(),
    props.me.skills,
  );
  const myUncertain = props.state.uncertainWorks.filter(
    (u) => u.assigneeId === props.me.id && u.status === "active",
  );
  const setCap = useMutation({
    mutationFn: async (c: number) =>
      await api.setDayCapacity({
        memberId: props.me.id,
        date,
        capacity: c as 0 | 0.5 | 1,
      }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const updUncertain = useMutation({
    mutationFn: async (args: { id: number; consumed: number }) =>
      await api.updateUncertain(args),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });

  // Addition request form
  const [reqKind, setReqKind] = useState<"task" | "uncertain">("task");
  const [reqProject, setReqProject] = useState<string>(
    props.state.projects[0] ? String(props.state.projects[0].id) : "",
  );
  const [reqGroup, setReqGroup] = useState("");
  const [reqTitle, setReqTitle] = useState("");
  const [reqVolume, setReqVolume] = useState("medium");
  const [reqDifficulty, setReqDifficulty] = useState("medium");
  const [reqBuckets, setReqBuckets] = useState("0.5");
  const [reqCriteria, setReqCriteria] = useState("");
  const [reqSkills, setReqSkills] = useState("");
  const [reqComment, setReqComment] = useState("");
  const [reqMsg, setReqMsg] = useState<string | null>(null);
  const reqGroups = props.state.groups.filter((g) => g.projectId === Number(reqProject));
  const sendRequest = useMutation({
    mutationFn: async () =>
      await api.requestAddition({
        kind: reqKind,
        projectId: Number(reqProject),
        groupId: reqGroup === "" ? null : Number(reqGroup),
        title: reqTitle.trim(),
        volume: reqKind === "task" ? (reqVolume as Task["volume"]) : null,
        difficulty: reqKind === "task" ? (reqDifficulty as Task["difficulty"]) : null,
        buckets: Number(reqBuckets),
        completionCriteria:
          reqKind === "task" ? (reqCriteria.trim() === "" ? null : reqCriteria.trim()) : null,
        requiredSkills: reqKind === "task" ? parseSkillsInput(reqSkills) : null,
        requestedById: props.me.id,
        comment: reqComment.trim() === "" ? null : reqComment.trim(),
      }),
    onSuccess: () => {
      refresh();
      setReqTitle("");
      setReqCriteria("");
      setReqSkills("");
      setReqComment("");
      setReqMsg(t("member.requestSent"));
    },
    onError: (e) => setErr(e.message),
  });
  // Interruption recording (actuals only, no estimate)
  const [intProject, setIntProject] = useState<string>(
    props.state.projects[0] ? String(props.state.projects[0].id) : "",
  );
  const [intTitle, setIntTitle] = useState("");
  const [intActual, setIntActual] = useState("0.5");
  const [intMsg, setIntMsg] = useState<string | null>(null);
  const recordInt = useMutation({
    mutationFn: async () =>
      await api.recordInterruption({
        projectId: Number(intProject),
        title: intTitle.trim(),
        actual: Number(intActual),
        date,
        memberId: props.me.id,
      }),
    onSuccess: () => {
      refresh();
      setIntTitle("");
      setIntMsg(t("member.interruptionRecorded"));
    },
    onError: (e) => setErr(e.message),
  });
  const myRequests = props.state.approvals
    .filter((a) => a.requestedById === props.me.id)
    .slice()
    .reverse();

  return (
    <div>
      <Section
        title={t("member.bucketTitle", { name: props.me.name })}
        right={
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={t("member.prevDay")}
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => setDate(shiftDate(date, -1))}
            >
              ←
            </button>
            <input
              aria-label={t("member.targetDate")}
              type="date"
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
            />
            <button
              type="button"
              aria-label={t("member.nextDay")}
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => setDate(shiftDate(date, 1))}
            >
              →
            </button>
          </div>
        }
      >
        <div className="mb-2 flex items-stretch gap-1">
          <button
            type="button"
            aria-label={t("member.prevWeek")}
            className="rounded-md border border-[var(--border)] px-1.5 text-sm text-[var(--text)]"
            onClick={() => setDate(shiftDate(date, -7))}
          >
            ←
          </button>
          <div className="grid flex-1 grid-cols-7 gap-1">
            {weekDates(date).map((d) => {
              const u = dayUsed(props.state, props.me.id, d);
              const cap = capacityFor(props.state, props.me.id, d);
              const pct = cap > 0 ? Math.min(100, Math.round((u / cap) * 100)) : 0;
              const nonWorking = !isWorkingDay(props.state.calendarDays, d);
              const selected = d === date;
              const isToday = d === todayStr();
              return (
                <button
                  key={d}
                  type="button"
                  aria-label={t("member.weekDayAria", {
                    date: d,
                    used: fmtB(u),
                    capacity: fmtB(cap),
                  })}
                  aria-pressed={selected}
                  className={`rounded-md border px-0.5 py-1 text-center ${
                    selected
                      ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                      : nonWorking
                        ? "border-transparent bg-[var(--surface-alt)] text-[var(--dim)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                  }`}
                  onClick={() => setDate(d)}
                >
                  <span className="block text-[10px] leading-tight">
                    {weekdayShort(d)}
                    {isToday ? (
                      <span className={selected ? "text-[var(--on-accent)]" : "text-[var(--danger)]"}> ●</span>
                    ) : null}
                  </span>
                  <span className="num block text-sm font-bold leading-tight">
                    {Number(d.slice(8))}
                  </span>
                  <span className="num block text-[10px] leading-tight">
                    {fmtB(u)}/{fmtB(cap)}
                  </span>
                  <span
                    className={`mt-0.5 block h-1 w-full overflow-hidden rounded-full ${
                      selected ? "bg-white/40" : "bg-[var(--surface-alt)]"
                    }`}
                  >
                    <span
                      className={`block h-full ${
                        selected
                          ? "bg-white"
                          : cap > 0 && u > cap
                            ? "bg-[var(--danger)]"
                            : "bg-[var(--accent)]"
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label={t("member.nextWeek")}
            className="rounded-md border border-[var(--border)] px-1.5 text-sm text-[var(--text)]"
            onClick={() => setDate(shiftDate(date, 7))}
          >
            →
          </button>
        </div>
        <Card>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <p className="text-xs text-[var(--dim)]">{t("member.capacityLabel")}</p>
              <div className="mt-1 flex gap-1" role="group" aria-label={t("member.capacityAria")}>
                {[1, 0.5, 0].map((c) => (
                  <button
                    key={c}
                    type="button"
                    className={`num rounded-md px-3 py-1.5 text-sm font-bold ${
                      capacity === c
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border border-[var(--border)] text-[var(--text)]"
                    }`}
                    onClick={() => setCap.mutate(c)}
                  >
                    {fmtB(c)}
                  </button>
                ))}
              </div>
            </div>
            <p className="num text-sm text-[var(--text)]">
              {t("member.filledLine", { used: fmtB(used), capacity: fmtB(capacity) })}
              {capacity > 0 && used > capacity ? (
                <span className="font-bold text-[var(--danger)]">{t("member.overCapacity")}</span>
              ) : null}
            </p>
          </div>
          <div className="mt-2 h-3.5 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
            <div
              className={`h-full rounded-full ${used > capacity && capacity > 0 ? "bg-[var(--danger)]" : "bg-[var(--accent)]"}`}
              style={{ width: `${fillPct}%` }}
            />
          </div>
          {!isWorkingDay(props.state.calendarDays, date) ? (
            <p className="mt-2 text-xs text-[var(--dim)]">
              <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 font-bold text-[var(--danger)]">
                {t("member.nonWorkingBadge", {
                  kind:
                    dayKind(props.state.calendarDays, date) === "holiday"
                      ? dayKindLabels().holiday
                      : dayKind(props.state.calendarDays, date) === "dayoff"
                        ? dayKindLabels().dayoff
                        : dayKindLabels().weekend,
                })}
              </span>
              {t("ui.metaSep")}
              {t("member.nonWorkingNote")}
            </p>
          ) : null}
          <ErrText text={err} />
          {myTasks.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--dim)]">{t("member.bucketEmpty")}</p>
          ) : (
            <ul className="mt-1 divide-y divide-[var(--border)]">
              {myTasks.map((t) => (
                <MyTaskRow key={t.id} state={props.state} task={t} date={date} />
              ))}
            </ul>
          )}
        </Card>
      </Section>

      {myUncertain.length > 0 ? (
        <Section title={t("member.myUncertain")}>
          <Card>
            <ul className="divide-y divide-[var(--border)]">
              {myUncertain.map((u) => (
                <li key={u.id} className="py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-[var(--text)]">{u.title}</span>
                    <span className="num text-xs text-[var(--dim)]">
                      {t("common.budgetConsumed", {
                        budget: fmtB(u.budget),
                        consumed: fmtB(u.consumed),
                      })}
                    </span>
                    {u.consumed >= u.budget ? (
                      <span className="text-xs font-bold text-[var(--danger)]">
                        {t("loe.reachedTitle")}
                      </span>
                    ) : null}
                    <label className="ml-auto flex items-center gap-1 text-xs text-[var(--dim)]">
                      {t("member.recordConsumption")}
                      <select
                        aria-label={t("common.consumedAria", { title: u.title })}
                        className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
                        value={String(u.consumed)}
                        onChange={(e) =>
                          updUncertain.mutate({ id: u.id, consumed: Number(e.target.value) })
                        }
                      >
                        {ACTUAL_OPTIONS.concat([3.5, 4, 4.5, 5]).map((o) => (
                          <option key={o} value={String(o)}>
                            {fmtB(o)}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <UncertainDecision
                    state={props.state}
                    uncertain={u}
                    meId={props.me.id}
                    isLeader={isLeader}
                  />
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      ) : null}

      <Section title={t("member.pullSection")}>
        <Card>
          {pool.length > 0 ? (
            <p className="mb-1 text-xs text-[var(--dim)]">{t("member.poolNote")}</p>
          ) : null}
          {pool.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">{t("member.poolEmptyLong")}</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {pool.map((t) => (
                <PoolRow
                  key={t.id}
                  state={props.state}
                  task={t}
                  memberId={props.me.id}
                  date={date}
                  heldSkills={props.me.skills}
                />
              ))}
            </ul>
          )}
        </Card>
      </Section>

      <Section title={t("member.interruptionSection")}>
        <Card>
          <p className="text-xs text-[var(--dim)]">{t("member.interruptionNote")}</p>
          <InterruptionRateLine
            tasks={props.state.tasks.filter((x) => x.assigneeId === props.me.id)}
            month={date.slice(0, 7)}
          />
          <div className="mt-2 grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.projectLabel")}</span>
              <select
                aria-label={t("common.projectLabel")}
                className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={intProject}
                onChange={(e) => setIntProject(e.target.value)}
              >
                {props.state.projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("member.interruptionTitle")}</span>
              <input
                {...FIELDS.recordInterruption.title}
                aria-label={t("member.interruptionTitle")}
                className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={intTitle}
                onChange={(e) => setIntTitle(e.target.value)}
              />
            </label>
            <BucketSelect
              label={t("member.interruptionActual")}
              value={intActual}
              onChange={setIntActual}
              options={[0.5, 1, 1.5, 2, 2.5, 3]}
            />
          </div>
          {intMsg ? <p className="mt-2 text-sm text-[var(--ok)]">{intMsg}</p> : null}
          <button
            type="button"
            className="mt-2 min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!intTitle.trim() || !intProject || recordInt.isPending}
            onClick={() => recordInt.mutate()}
          >
            {t("member.recordInterruption")}
          </button>
        </Card>
      </Section>

      <Section title={t("common.reworkSection")}>
        <Card>
          <p className="text-xs text-[var(--dim)]">{t("common.reworkNote")}</p>
          <div className="mt-2">
            <ReworkRecordForm
              state={props.state}
              memberId={props.me.id}
              onlyMine={!isLeader}
              date={date}
            />
          </div>
        </Card>
      </Section>

      {!isLeader ? (
        <Section title={t("member.requestSection")}>
          <Card>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.kindLabel")}</span>
              <select
                aria-label={t("common.kindLabel")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={reqKind}
                onChange={(e) => setReqKind(e.target.value as "task" | "uncertain")}
              >
                <option value="task">{t("member.kindTask")}</option>
                <option value="uncertain">{t("member.kindUncertain")}</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.projectLabel")}</span>
              <select
                aria-label={t("common.projectLabel")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={reqProject}
                onChange={(e) => {
                  setReqProject(e.target.value);
                  setReqGroup("");
                }}
              >
                {props.state.projects.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("leader.packOptional")}</span>
              <select
                aria-label={t("leader.packAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={reqGroup}
                onChange={(e) => setReqGroup(e.target.value)}
              >
                <option value="">{t("common.pool")}</option>
                {reqGroups.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.titleLabel")}</span>
              <input
                {...FIELDS.requestAddition.title}
                aria-label={t("member.requestTitleAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={reqTitle}
                onChange={(e) => setReqTitle(e.target.value)}
              />
            </label>
            {reqKind === "task" ? (
              <VolumeDifficultySelects
                volume={reqVolume}
                difficulty={reqDifficulty}
                onVolume={setReqVolume}
                onDifficulty={setReqDifficulty}
              />
            ) : null}
            <BucketSelect
              label={reqKind === "task" ? t("member.requestedInitial") : t("common.budgetMax")}
              value={reqBuckets}
              onChange={setReqBuckets}
              options={reqKind === "task" ? ESTIMATE_OPTIONS : BUDGET_OPTIONS}
            />
            {reqKind === "task" ? (
              <div className="col-span-2">
                <SkillsInput
                  label={t("common.requiredSkills")}
                  value={reqSkills}
                  onChange={setReqSkills}
                  name={FIELDS.requestAddition.requiredSkills.name}
                />
              </div>
            ) : null}
            {reqKind === "task" ? (
              <label className="block col-span-2">
                <span className="text-xs text-[var(--dim)]">{t("common.completionCriteria")}</span>
                <textarea
                  {...FIELDS.requestAddition.completionCriteria}
                  aria-label={t("common.completionCriteriaAria")}
                  className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                  rows={2}
                  value={reqCriteria}
                  onChange={(e) => setReqCriteria(e.target.value)}
                  placeholder={t("common.completionCriteriaPh")}
                />
              </label>
            ) : null}
            <label className="block col-span-2">
              <span className="text-xs text-[var(--dim)]">{t("member.requestComment")}</span>
              <textarea
                {...FIELDS.requestAddition.comment}
                aria-label={t("member.requestCommentAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                rows={2}
                value={reqComment}
                onChange={(e) => setReqComment(e.target.value)}
                placeholder={t("member.requestCommentPh")}
              />
            </label>
          </div>
          {reqMsg ? <p className="mt-2 text-sm text-[var(--ok)]">{reqMsg}</p> : null}
          <button
            type="button"
            className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!reqTitle.trim() || !reqProject || sendRequest.isPending}
            onClick={() => {
              if (!reqTitle.trim()) {
                setErr(t("common.enterTitle"));
                return;
              }
              sendRequest.mutate();
            }}
          >
            {t("member.sendRequest")}
          </button>
          </Card>
        </Section>
      ) : null}

      {!isLeader && myRequests.length > 0 ? (
        <Section title={t("member.myRequests")}>
          <div className="space-y-2">
            {myRequests.map((a) => {
              const project = props.state.projects.find((p) => p.id === a.projectId);
              const group =
                a.groupId != null
                  ? props.state.groups.find((g) => g.id === a.groupId)
                  : null;
              return (
                <Card key={a.id}>
                  <p className="text-sm font-bold text-[var(--text)]">
                    {a.kind === "task" ? t("leader.kindTaskAdd") : t("leader.kindUncertainAdd")}
                    {t("ui.colon")}
                    {a.title}
                    <span
                      className={`ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
                        a.status === "approved"
                          ? "text-[var(--ok)]"
                          : a.status === "rejected"
                            ? "text-[var(--danger)]"
                            : "text-[var(--accent-ink)]"
                      }`}
                    >
                      {approvalStatusLabels()[a.status]}
                    </span>
                    <ApprovalWaitingBadge state={props.state} approval={a} />
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--dim)]">
                    {project?.name ?? ""}
                    {group ? t("member.metaPack", { name: group.name }) : t("member.metaPool")}
                    {a.buckets != null
                      ? a.kind === "task"
                        ? t("member.metaInitial", { v: fmtB(a.buckets) })
                        : t("member.metaBudget", { v: fmtB(a.buckets) })
                      : ""}
                    {a.requiredSkills.length > 0
                      ? ` / ${t("common.skillTags", { tags: a.requiredSkills.join(", ") })}`
                      : ""}
                  </p>
                  <CriteriaText
                    label={a.completionCriteria ? t("common.completionCriteriaLine", { text: a.completionCriteria }) : ""}
                    text={a.completionCriteria}
                  />
                  <ApprovalHistory state={props.state} approval={a} />
                  {a.status === "rejected" ? (
                    <ResubmitForm state={props.state} approval={a} me={props.me} />
                  ) : null}
                </Card>
              );
            })}
          </div>
        </Section>
      ) : null}

      <Section title={t("member.myAccuracy")}>
        <Card>
          <AccuracyChart state={props.state} memberId={props.me.id} />
        </Card>
      </Section>
    </div>
  );
}
