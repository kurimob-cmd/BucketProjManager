// Leader views: group management, approvals, lightning lines, project EVM,
// member management. ProjectView is also used read-only by members.

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import { MONTH_NAMES_EN, WEEKDAY_NAMES, getLang, readStoredLang, t as i18nT, useLang } from "./i18n";
import {
approvalStatusLabels,
capacityFor,
categoryEvms,
dayUsed,
difficultyLabels,
statusLabels,
volumeLabels,
fmtB,
fmtRatio,
fmtDateTime,
frameChangesOf,
frameReasonLabels,
groupFrameSum,
groupPacksByCategory,
memberBreakdown,
orderPacksByChain,
orderPoolForPull,
orderTasksByChain,
parseSkillsInput,
packDependents,
packGanttRows,
packReadiness,
packStatusById,
summarizePackCategory,
taskDependents,
dayKindLabels,
dayKind,
isWorkingDay,
shiftDate,
weekDates,
weekdayShort,
taskGanttRows, todayStr,
type Approval,
type Group,
type Member,
type State,
type Task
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
EvmPanel,
FIELDS,
ForecastLine,
GraduatedFromLine,
GanttProgressChart,
PoolBadges,
ReworkLines,
ReworkRateLine,
ReworkRecordForm,
Section,
SkillTagsBadge,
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

/* ---------------- Group management ---------------- */

function TaskEditForm(props: { state: State; task: Task; onDone: () => void }) {
  const { t: tr } = useLang();
  const t = props.task;
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [title, setTitle] = useState(t.title);
  const [volume, setVolume] = useState<string>(t.volume);
  const [difficulty, setDifficulty] = useState<string>(t.difficulty);
  const [pre, setPre] = useState<string>(t.preEstimate != null ? String(t.preEstimate) : "");
  const [priority, setPriority] = useState<string>(String(t.priority));
  const [groupId, setGroupId] = useState<string>(t.groupId != null ? String(t.groupId) : "");
  const [pred, setPred] = useState<string>(t.predecessorId != null ? String(t.predecessorId) : "");
  const [criteria, setCriteria] = useState(t.completionCriteria ?? "");
  const [skills, setSkills] = useState(t.requiredSkills.join(", "));
  const [waitingFor, setWaitingFor] = useState(t.waitingFor ?? "");
  const [waitingSince, setWaitingSince] = useState(t.waitingSince ?? "");
  const groups = props.state.groups.filter((g) => g.projectId === t.projectId);
  const dependents = taskDependents(props.state, t.id);
  const effectiveGroupId = groupId === "" ? null : Number(groupId);
  const predOptions = props.state.tasks.filter(
    (x) =>
      x.projectId === t.projectId &&
      (x.groupId ?? null) === effectiveGroupId &&
      x.id !== t.id &&
      !dependents.has(x.id),
  );
  const predValue = predOptions.some((x) => String(x.id) === pred) ? pred : "";
  const save = useMutation({
    mutationFn: async () =>
      await api.updateTask({
        id: t.id,
        title: title.trim(),
        volume: volume as Task["volume"],
        difficulty: difficulty as Task["difficulty"],
        preEstimate: pre === "" ? null : Number(pre),
        priority: Math.max(1, Math.min(999, Number(priority) || 100)),
        groupId: groupId === "" ? null : Number(groupId),
        predecessorId: predValue === "" ? null : Number(predValue),
        completionCriteria: criteria.trim() === "" ? null : criteria.trim(),
        requiredSkills: parseSkillsInput(skills),
        waitingFor: waitingSince === "" ? null : waitingFor.trim() || null,
        waitingSince: waitingSince === "" ? null : waitingSince,
      }),
    onSuccess: () => {
      refresh();
      props.onDone();
    },
    onError: (e) => setErr(e.message),
  });
  const del = useMutation({
    mutationFn: async () => await api.deleteTask({ id: t.id }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  return (
    <div className="mt-2 rounded-md bg-[var(--surface-alt)] p-2">
      <label className="block">
        <span className="text-xs text-[var(--dim)]">{tr("leader.taskName")}</span>
        <input
          {...FIELDS.updateTask.title}
          aria-label={tr("leader.taskName")}
          className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="mt-2 block">
        <span className="text-xs text-[var(--dim)]">{tr("common.completionCriteria")}</span>
        <textarea
          {...FIELDS.updateTask.completionCriteria}
          aria-label={tr("common.completionCriteriaAria")}
          className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          rows={2}
          value={criteria}
          onChange={(e) => setCriteria(e.target.value)}
          placeholder={tr("common.completionCriteriaPh")}
        />
      </label>
      <div className="mt-2">
        <SkillsInput
          label={tr("common.requiredSkills")}
          value={skills}
          onChange={setSkills}
          name={FIELDS.updateTask.requiredSkills.name}
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{tr("common.waitingFor")}</span>
          <input
            {...FIELDS.updateTask.waitingFor}
            aria-label={tr("common.waitingFor")}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={waitingFor}
            onChange={(e) => setWaitingFor(e.target.value)}
            placeholder={tr("common.waitingForPh")}
          />
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{tr("common.waitingSince")}</span>
          <input
            {...FIELDS.updateTask.waitingSince}
            aria-label={tr("common.waitingSince")}
            type="date"
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={waitingSince}
            onChange={(e) => setWaitingSince(e.target.value)}
          />
        </label>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <VolumeDifficultySelects
          volume={volume}
          difficulty={difficulty}
          onVolume={setVolume}
          onDifficulty={setDifficulty}
        />
        <BucketSelect
          label={tr("leader.initialEstBuckets")}
          value={pre}
          onChange={setPre}
          options={ESTIMATE_OPTIONS}
          allowEmpty
        />
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{tr("leader.priorityHint")}</span>
          <input
            aria-label={tr("leader.priority")}
            type="number"
            min={1}
            max={999}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{tr("leader.belongsTo")}</span>
          <select
            aria-label={tr("leader.belongsToAria")}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={groupId}
            onChange={(e) => {
              setGroupId(e.target.value);
              setPred("");
            }}
          >
            <option value="">{tr("common.pool")}</option>
            {groups.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{tr("leader.predTask")}</span>
          <select
            aria-label={tr("leader.predTaskAria")}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={predValue}
            onChange={(e) => setPred(e.target.value)}
          >
            <option value="">{tr("common.predNoneReady")}</option>
            {predOptions.map((x) => (
              <option key={x.id} value={String(x.id)}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ErrText text={err} />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={!title.trim() || save.isPending}
          onClick={() => save.mutate()}
        >
          {tr("common.save")}
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
          onClick={props.onDone}
        >
          {tr("common.close")}
        </button>
        <button
          type="button"
          className="ml-auto rounded-md px-3 py-1.5 text-sm text-[var(--danger)]"
          onClick={() => del.mutate()}
        >
          {tr("common.delete")}
        </button>
      </div>
    </div>
  );
}

function AddTaskForm(props: { state: State; projectId: number; groupId: number | null }) {
  const { t } = useLang();
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [volume, setVolume] = useState("medium");
  const [difficulty, setDifficulty] = useState("medium");
  const [pre, setPre] = useState("0.5");
  const [priority, setPriority] = useState("100");
  const [pred, setPred] = useState("");
  const [criteria, setCriteria] = useState("");
  const [skills, setSkills] = useState("");
  const predOptions = props.state.tasks.filter(
    (x) => x.projectId === props.projectId && (x.groupId ?? null) === props.groupId,
  );
  const add = useMutation({
    mutationFn: async () =>
      await api.createTask({
        projectId: props.projectId,
        groupId: props.groupId,
        title: title.trim(),
        volume: volume as Task["volume"],
        difficulty: difficulty as Task["difficulty"],
        preEstimate: Number(pre),
        priority: Math.max(1, Math.min(999, Number(priority) || 100)),
        predecessorId: pred === "" ? null : Number(pred),
        completionCriteria: criteria.trim() === "" ? null : criteria.trim(),
        requiredSkills: parseSkillsInput(skills),
      }),
    onSuccess: () => {
      refresh();
      setTitle("");
      setPred("");
      setCriteria("");
      setSkills("");
      setOpen(false);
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
        {t("leader.addTask")}
      </button>
    );
  }
  return (
    <div className="mt-2 rounded-md bg-[var(--surface-alt)] p-2">
      <label className="block">
        <span className="text-xs text-[var(--dim)]">{t("leader.taskNameSplit")}</span>
        <input
          {...FIELDS.createTask.title}
          aria-label={t("leader.taskName")}
          className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <label className="mt-2 block">
        <span className="text-xs text-[var(--dim)]">{t("common.completionCriteria")}</span>
        <textarea
          {...FIELDS.createTask.completionCriteria}
          aria-label={t("common.completionCriteriaAria")}
          className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          rows={2}
          value={criteria}
          onChange={(e) => setCriteria(e.target.value)}
          placeholder={t("common.completionCriteriaPh")}
        />
      </label>
      <div className="mt-2">
        <SkillsInput
          label={t("common.requiredSkills")}
          value={skills}
          onChange={setSkills}
          name={FIELDS.createTask.requiredSkills.name}
        />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <VolumeDifficultySelects
          volume={volume}
          difficulty={difficulty}
          onVolume={setVolume}
          onDifficulty={setDifficulty}
        />
        <BucketSelect label={t("common.initialEstimate")} value={pre} onChange={setPre} options={ESTIMATE_OPTIONS} />
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{t("leader.priority")}</span>
          <input
            aria-label={t("leader.priority")}
            type="number"
            min={1}
            max={999}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{t("leader.predTask")}</span>
          <select
            aria-label={t("leader.predTaskAria")}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={pred}
            onChange={(e) => setPred(e.target.value)}
          >
            <option value="">{t("common.predNoneReady")}</option>
            {predOptions.map((x) => (
              <option key={x.id} value={String(x.id)}>
                {x.title}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ErrText text={err} />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={!title.trim() || add.isPending}
          onClick={() => {
            if (!title.trim()) {
              setErr(t("leader.enterTaskName"));
              return;
            }
            add.mutate();
          }}
        >
          {t("common.add")}
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
          onClick={() => setOpen(false)}
        >
          {t("common.cancel")}
        </button>
      </div>
    </div>
  );
}

function GroupCard(props: { state: State; group: Group }) {
  const { t: tr } = useLang();
  const refresh = useRefresh();
  const g = props.group;
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTaskId, setEditTaskId] = useState<number | null>(null);
  const [name, setName] = useState(g.name);
  const [category, setCategory] = useState(g.category ?? "");
  const [acceptance, setAcceptance] = useState(g.acceptanceCriteria ?? "");
  const [frame, setFrame] = useState(String(g.frame));
  const [due, setDue] = useState(g.dueDate ?? "");
  const [pred, setPred] = useState(g.predecessorId != null ? String(g.predecessorId) : "");
  const leaders = props.state.members.filter((m) => m.role === "leader");
  const changerOptions = leaders.length > 0 ? leaders : props.state.members;
  const [changerId, setChangerId] = useState<string>(
    changerOptions[0] ? String(changerOptions[0].id) : "",
  );
  const [frameComment, setFrameComment] = useState("");
  const [frameReasonKind, setFrameReasonKind] = useState("");
  const frameChanged = Number(frame) !== g.frame;
  const [showFrameHistory, setShowFrameHistory] = useState(false);
  const frameChanges = frameChangesOf(props.state, g.id);
  const tasks = orderTasksByChain(props.state.tasks.filter((t) => t.groupId === g.id));
  const sum = groupFrameSum(props.state.tasks, g.id);
  const over = sum > g.frame;
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const readiness = packReadiness(props.state, g);
  const predName =
    g.predecessorId != null
      ? (props.state.groups.find((x) => x.id === g.predecessorId)?.name ?? null)
      : null;
  const dependents = packDependents(props.state, g.id);
  const predOptions = props.state.groups.filter(
    (x) => x.projectId === g.projectId && x.id !== g.id && !dependents.has(x.id),
  );
  const categoryOptions = [
    ...new Set(
      props.state.groups
        .filter((x) => x.projectId === g.projectId && x.category != null)
        .map((x) => x.category as string),
    ),
  ];
  const save = useMutation({
    mutationFn: async () =>
      await api.updateGroup({
        id: g.id,
        name: name.trim(),
        category: category.trim() === "" ? null : category.trim(),
        acceptanceCriteria: acceptance.trim() === "" ? null : acceptance.trim(),
        frame: Number(frame),
        dueDate: due === "" ? null : due,
        predecessorId: pred === "" ? null : Number(pred),
        changedById: changerId === "" ? null : Number(changerId),
        frameReasonKind:
          frameReasonKind === ""
            ? null
            : (frameReasonKind as "scope" | "overrun" | "other"),
        frameComment: frameComment.trim() === "" ? null : frameComment.trim(),
      }),
    onSuccess: () => {
      refresh();
      setEditing(false);
      setFrameComment("");
      setFrameReasonKind("");
    },
    onError: (e) => setErr(e.message),
  });
  const del = useMutation({
    mutationFn: async () => await api.deleteGroup({ id: g.id }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  return (
    <Card className="mt-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className="text-base font-bold text-[var(--text)]">{g.name}</h3>
        <span className="num text-sm text-[var(--dim)]">
          {tr("leader.frameLine", { frame: fmtB(g.frame), sum: fmtB(sum) })}
        </span>
        {g.dueDate ? (
          <span className="text-sm text-[var(--dim)]">{tr("leader.dueLine", { date: g.dueDate })}</span>
        ) : null}
        <span className="text-sm text-[var(--dim)]">
          {tr("leader.doneLine", { done: doneCount, total: tasks.length })}
        </span>
        {predName ? (
          <span className="text-sm text-[var(--dim)]">{tr("leader.predLine", { name: predName })}</span>
        ) : null}
        {readiness.done ? (
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
            {tr("leader.badgeDone")}
          </span>
        ) : readiness.ready ? (
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
            {tr("leader.badgeCanStart")}
          </span>
        ) : (
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--danger)]">
            {tr("leader.badgeWaiting", { name: readiness.waitingOn ?? "" })}
          </span>
        )}
        <button
          type="button"
          className="ml-auto text-sm text-[var(--accent-ink)] underline"
          onClick={() => setEditing((v) => !v)}
        >
          {tr("leader.editPack")}
        </button>
      </div>
      <CriteriaText
        label={g.acceptanceCriteria ? tr("common.acceptanceCriteriaLine", { text: g.acceptanceCriteria }) : ""}
        text={g.acceptanceCriteria}
      />
      <ForecastLine state={props.state} group={g} />
      <ReworkRateLine state={props.state} projectId={g.projectId} groupId={g.id} />
      {over ? (
        <p className="mt-1 rounded-md border border-[var(--danger)] px-2 py-1 text-sm font-bold text-[var(--danger)]">
          {tr("leader.overSignal", {
            sum: fmtB(sum),
            frame: fmtB(g.frame),
            over: fmtB(sum - g.frame),
          })}
        </p>
      ) : null}
      <div className="mt-1">
        <button
          type="button"
          className="text-xs text-[var(--accent-ink)] underline"
          onClick={() => setShowFrameHistory((v) => !v)}
        >
          {tr("leader.frameHistory", { n: frameChanges.length })}
        </button>
        {showFrameHistory ? (
          frameChanges.length === 0 ? (
            <p className="mt-1 text-xs text-[var(--dim)]">
              {tr("leader.frameHistoryNone", { frame: fmtB(g.frame) })}
            </p>
          ) : (
            <ul className="mt-1 space-y-1">
              {frameChanges
                .slice()
                .reverse()
                .map((c) => (
                  <li key={c.id} className="text-xs text-[var(--dim)]">
                    <span className="num font-bold text-[var(--text)]">
                      {tr("leader.frameChangeItem", {
                        old: fmtB(c.oldFrame),
                        new: fmtB(c.newFrame),
                      })}
                    </span>
                    {c.changedById != null
                      ? `${tr("ui.metaSep")}${tr("leader.changedBy", {
                          name:
                            props.state.members.find((m) => m.id === c.changedById)?.name ?? "?",
                        })}`
                      : ""}
                    {c.reasonKind != null
                      ? `${tr("ui.metaSep")}${tr("leader.frameChangeReason", {
                          kind: frameReasonLabels()[c.reasonKind],
                        })}`
                      : ""}
                    {`${tr("ui.metaSep")}${fmtDateTime(c.createdAt)}`}
                    {c.comment ? (
                      <>
                        <br />
                        <span className="text-[var(--text)]">
                          {tr("common.quoted", { text: c.comment })}
                        </span>
                      </>
                    ) : null}
                  </li>
                ))}
            </ul>
          )
        ) : null}
      </div>
      {editing ? (
        <div className="mt-2 rounded-md bg-[var(--surface-alt)] p-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.deliverableName")}</span>
              <input
                {...FIELDS.updateGroup.name}
                aria-label={tr("leader.deliverableName")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <BucketSelect
              label={tr("leader.frameTotal")}
              value={frame}
              onChange={setFrame}
              options={[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10]}
            />
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.categoryLabel")}</span>
              <input
                {...FIELDS.updateGroup.category}
                aria-label={tr("leader.category")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder={tr("leader.categoryPh")}
                list={`pack-category-options-${g.id}`}
              />
              <datalist id={`pack-category-options-${g.id}`}>
                {categoryOptions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("common.dueDate")}</span>
              <input
                aria-label={tr("common.dueDate")}
                type="date"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.predPackEdit")}</span>
              <select
                aria-label={tr("leader.predPackAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={pred}
                onChange={(e) => setPred(e.target.value)}
              >
                <option value="">{tr("common.predNoneStart")}</option>
                {predOptions.map((x) => (
                  <option key={x.id} value={String(x.id)}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.frameReasonKind")}</span>
              <select
                {...FIELDS.updateGroup.frameReasonKind}
                aria-label={tr("leader.frameReasonKindAria")}
                aria-required={frameChanged}
                className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={frameReasonKind}
                onChange={(e) => setFrameReasonKind(e.target.value)}
              >
                <option value="">{tr("leader.frameReasonSelect")}</option>
                {Object.entries(frameReasonLabels()).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.frameReason")}</span>
              <input
                {...FIELDS.updateGroup.frameComment}
                aria-required={frameChanged}
                aria-label={tr("leader.frameReasonAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={frameComment}
                onChange={(e) => setFrameComment(e.target.value)}
                placeholder={tr("leader.frameReasonPh")}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.changer")}</span>
              <select
                aria-label={tr("leader.changerAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={changerId}
                onChange={(e) => setChangerId(e.target.value)}
              >
                {changerOptions.map((m) => (
                  <option key={m.id} value={String(m.id)}>
                    {m.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="mt-2 block">
            <span className="text-xs text-[var(--dim)]">{tr("common.acceptanceCriteria")}</span>
            <textarea
              {...FIELDS.updateGroup.acceptanceCriteria}
              aria-label={tr("common.acceptanceCriteriaAria")}
              className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              rows={2}
              value={acceptance}
              onChange={(e) => setAcceptance(e.target.value)}
              placeholder={tr("common.acceptanceCriteriaPh")}
            />
          </label>
          <ErrText text={err} />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="min-h-[44px] rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
              disabled={
                !name.trim() ||
                save.isPending ||
                (frameChanged && (frameReasonKind === "" || frameComment.trim() === ""))
              }
              onClick={() => save.mutate()}
            >
              {tr("common.save")}
            </button>
            <button
              type="button"
              className="ml-auto rounded-md px-3 py-1.5 text-sm text-[var(--danger)]"
              onClick={() => del.mutate()}
            >
              {tr("leader.deletePack")}
            </button>
          </div>
        </div>
      ) : null}
      <ul className="mt-2 divide-y divide-[var(--border)]">
        {tasks.map((t) => (
          <li key={t.id} className="py-2">
            <div className="flex items-baseline gap-2">
              <span className="text-sm text-[var(--text)]">{t.title}</span>
              <button
                type="button"
                className="ml-auto shrink-0 text-xs text-[var(--accent-ink)] underline"
                onClick={() => setEditTaskId(editTaskId === t.id ? null : t.id)}
              >
                {tr("common.edit")}
              </button>
            </div>
            <TaskMeta task={t} />
            <TaskReadinessBadge state={props.state} task={t} />
            <WaitingBadge task={t} />
            <CriteriaText
              label={t.completionCriteria ? tr("common.completionCriteriaLine", { text: t.completionCriteria }) : ""}
              text={t.completionCriteria}
            />
            <GraduatedFromLine state={props.state} taskId={t.id} />
            <ReworkLines state={props.state} taskId={t.id} canDelete />
            {t.assigneeId != null ? (
              <span className="text-xs text-[var(--dim)]">
                {tr("common.assignee", {
                  name: props.state.members.find((m) => m.id === t.assigneeId)?.name ?? "?",
                })}
                {t.plannedDate ? `${tr("ui.dotSep")}${t.plannedDate}` : ""}
              </span>
            ) : null}
            {editTaskId === t.id ? (
              <TaskEditForm state={props.state} task={t} onDone={() => setEditTaskId(null)} />
            ) : null}
          </li>
        ))}
        {tasks.length === 0 ? (
          <li className="py-2 text-sm text-[var(--dim)]">{tr("leader.packEmpty")}</li>
        ) : null}
      </ul>
      <AddTaskForm state={props.state} projectId={g.projectId} groupId={g.id} />
    </Card>
  );
}

function UncertainRow(props: { state: State; id: number; meId: number }) {
  const { t } = useLang();
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const u = props.state.uncertainWorks.find((x) => x.id === props.id);
  const upd = useMutation({
    mutationFn: async (args: { consumed?: number }) =>
      await api.updateUncertain({ id: props.id, ...args }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const del = useMutation({
    mutationFn: async () => await api.deleteUncertain({ id: props.id }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  if (!u) return null;
  const overBudget = u.consumed >= u.budget;
  return (
    <li className="py-2">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="text-sm text-[var(--text)]">{u.title}</span>
        <span className="num text-xs text-[var(--dim)]">
          {t("common.budgetConsumed", { budget: fmtB(u.budget), consumed: fmtB(u.consumed) })}
          {u.assigneeId != null
            ? t("common.assignee", {
                name: props.state.members.find((m) => m.id === u.assigneeId)?.name ?? "?",
              })
            : ""}
        </span>
        {overBudget && u.status === "active" ? (
          <span className="text-xs font-bold text-[var(--danger)]">{t("leader.budgetReached")}</span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-xs text-[var(--dim)]">
          {t("leader.consumed")}
          <select
            aria-label={t("common.consumedAria", { title: u.title })}
            className="min-h-[44px] rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
            value={String(u.consumed)}
            onChange={(e) => upd.mutate({ consumed: Number(e.target.value) })}
          >
            {ACTUAL_OPTIONS.concat([3.5, 4, 4.5, 5]).map((o) => (
              <option key={o} value={String(o)}>
                {fmtB(o)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="ml-auto min-h-[44px] px-2 text-xs text-[var(--danger)]"
          onClick={() => del.mutate()}
        >
          {t("common.delete")}
        </button>
      </div>
      <UncertainDecision state={props.state} uncertain={u} meId={props.meId} isLeader />
      <ErrText text={err} />
    </li>
  );
}

export function GroupsView(props: { state: State; projectId: number; meId: number }) {
  const { t: tr } = useLang();
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [gName, setGName] = useState("");
  const [gCategory, setGCategory] = useState("");
  const [gAcceptance, setGAcceptance] = useState("");
  const [gFrame, setGFrame] = useState("3");
  const [gDue, setGDue] = useState("");
  const [gPred, setGPred] = useState("");
  const [uTitle, setUTitle] = useState("");
  const [uBudget, setUBudget] = useState("2");
  const [uGroup, setUGroup] = useState("");
  const groups = orderPacksByChain(
    props.state.groups.filter((g) => g.projectId === props.projectId),
  );
  const categorySuggestions = [
    ...new Set(groups.map((g) => g.category).filter((c): c is string => c != null)),
  ];
  const hasCategories = groups.some((g) => g.category != null);
  const categorySections = hasCategories ? groupPacksByCategory(groups) : [];
  const packStatus = packStatusById(props.state, props.projectId, todayStr());
  const poolTasks = orderPoolForPull(
    props.state,
    props.state.tasks.filter(
      (t) => t.projectId === props.projectId && t.groupId == null && t.status === "pool",
    ),
    todayStr(),
  );
  const uncertains = props.state.uncertainWorks.filter((u) => u.projectId === props.projectId);
  const createGroup = useMutation({
    mutationFn: async () =>
      await api.createGroup({
        projectId: props.projectId,
        name: gName.trim(),
        category: gCategory.trim() === "" ? null : gCategory.trim(),
        acceptanceCriteria: gAcceptance.trim() === "" ? null : gAcceptance.trim(),
        frame: Number(gFrame),
        dueDate: gDue === "" ? null : gDue,
        predecessorId: gPred === "" ? null : Number(gPred),
      }),
    onSuccess: () => {
      refresh();
      setGName("");
      setGCategory("");
      setGAcceptance("");
      setGPred("");
    },
    onError: (e) => setErr(e.message),
  });
  const createUncertain = useMutation({
    mutationFn: async () =>
      await api.createUncertain({
        projectId: props.projectId,
        groupId: uGroup === "" ? null : Number(uGroup),
        title: uTitle.trim(),
        budget: Number(uBudget),
      }),
    onSuccess: () => {
      refresh();
      setUTitle("");
    },
    onError: (e) => setErr(e.message),
  });
  const [editPoolId, setEditPoolId] = useState<number | null>(null);
  return (
    <div>
      <Section title={tr("leader.packsSection")}>
        <Card>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.deliverableName")}</span>
              <input
                {...FIELDS.createGroup.name}
                aria-label={tr("leader.deliverableName")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gName}
                onChange={(e) => setGName(e.target.value)}
              />
            </label>
            <BucketSelect
              label={tr("leader.frameRough")}
              value={gFrame}
              onChange={setGFrame}
              options={[1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10]}
            />
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.duePacksOnly")}</span>
              <input
                aria-label={tr("common.dueDate")}
                type="date"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gDue}
                onChange={(e) => setGDue(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.predPack")}</span>
              <select
                aria-label={tr("leader.predPackAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gPred}
                onChange={(e) => setGPred(e.target.value)}
              >
                <option value="">{tr("common.predNoneStart")}</option>
                {groups.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.categoryLabel")}</span>
              <input
                {...FIELDS.createGroup.category}
                aria-label={tr("leader.category")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gCategory}
                onChange={(e) => setGCategory(e.target.value)}
                placeholder={tr("leader.categoryPh")}
                list="pack-category-options-new"
              />
              <datalist id="pack-category-options-new">
                {categorySuggestions.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </label>
          </div>
          <label className="mt-2 block">
            <span className="text-xs text-[var(--dim)]">{tr("common.acceptanceCriteria")}</span>
            <textarea
              {...FIELDS.createGroup.acceptanceCriteria}
              aria-label={tr("common.acceptanceCriteriaAria")}
              className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              rows={2}
              value={gAcceptance}
              onChange={(e) => setGAcceptance(e.target.value)}
              placeholder={tr("common.acceptanceCriteriaPh")}
            />
          </label>
          <ErrText text={err} />
          <button
            type="button"
            className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!gName.trim() || createGroup.isPending}
            onClick={() => {
              if (!gName.trim()) {
                setErr(tr("leader.enterDeliverable"));
                return;
              }
              createGroup.mutate();
            }}
          >
            {tr("leader.createPack")}
          </button>
        </Card>
        {hasCategories
          ? categorySections.map((section) => {
              const summary = summarizePackCategory(
                props.state,
                section.groups,
                packStatus,
                todayStr(),
              );
              return (
                <div key={section.category ?? "__uncategorized__"}>
                  <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                    <h3 className="text-base font-bold text-[var(--text)]">
                      {section.category ?? tr("leader.uncategorized")}
                    </h3>
                    <span className="text-sm text-[var(--dim)]">
                      {tr("leader.categorySummary", {
                        count: summary.packCount,
                        done: summary.doneCount,
                        active: summary.inProgressCount,
                        behind: summary.behindCount,
                      })}
                    </span>
                    <span className="num text-sm text-[var(--dim)]">
                      {tr("leader.categoryFrameProgress", {
                        frame: fmtB(summary.frameSum),
                        pct: summary.progressPct,
                        ev: fmtB(summary.evm.ev),
                        bac: fmtB(summary.evm.bac),
                      })}
                    </span>
                  </div>
                  {section.groups.map((g) => (
                    <GroupCard key={g.id} state={props.state} group={g} />
                  ))}
                </div>
              );
            })
          : groups.map((g) => <GroupCard key={g.id} state={props.state} group={g} />)}
        {groups.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">{tr("leader.noPacksYet")}</p>
        ) : null}
      </Section>

      <Section title={tr("leader.poolSection")}>
        <Card>
          {poolTasks.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">{tr("leader.poolEmpty")}</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {poolTasks.map((t) => (
                <li key={t.id} className="py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="num text-xs text-[var(--dim)]">
                      {tr("common.priority", { n: t.priority })}
                    </span>
                    <span className="text-sm text-[var(--text)]">{t.title}</span>
                    <button
                      type="button"
                      className="ml-auto shrink-0 text-xs text-[var(--accent-ink)] underline"
                      onClick={() => setEditPoolId(editPoolId === t.id ? null : t.id)}
                    >
                      {tr("common.edit")}
                    </button>
                  </div>
                  <TaskMeta task={t} />
                  <TaskReadinessBadge state={props.state} task={t} />
                  <WaitingBadge task={t} />
                  <PoolBadges state={props.state} task={t} />
                  <CriteriaText
                    label={t.completionCriteria ? tr("common.completionCriteriaLine", { text: t.completionCriteria }) : ""}
                    text={t.completionCriteria}
                  />
                  <GraduatedFromLine state={props.state} taskId={t.id} />
                  {editPoolId === t.id ? (
                    <TaskEditForm state={props.state} task={t} onDone={() => setEditPoolId(null)} />
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          <AddTaskForm state={props.state} projectId={props.projectId} groupId={null} />
        </Card>
      </Section>

      <Section title={tr("leader.uncertainSection")}>
        <Card>
          <p className="text-xs text-[var(--dim)]">{tr("leader.uncertainNote")}</p>
          {uncertains.length > 0 ? (
            <ul className="divide-y divide-[var(--border)]">
              {uncertains.map((u) => (
                <UncertainRow key={u.id} state={props.state} id={u.id} meId={props.meId} />
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">{tr("leader.uncertainNone")}</p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.uncertainTitle")}</span>
              <input
                {...FIELDS.createUncertain.title}
                aria-label={tr("leader.uncertainTitleAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={uTitle}
                onChange={(e) => setUTitle(e.target.value)}
              />
            </label>
            <BucketSelect label={tr("common.budgetMax")} value={uBudget} onChange={setUBudget} options={BUDGET_OPTIONS} />
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{tr("leader.packOptional")}</span>
              <select
                aria-label={tr("leader.packAria")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={uGroup}
                onChange={(e) => setUGroup(e.target.value)}
              >
                <option value="">{tr("common.none")}</option>
                {groups.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="button"
            className="mt-2 min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!uTitle.trim() || createUncertain.isPending}
            onClick={() => {
              if (!uTitle.trim()) {
                setErr(tr("leader.enterUncertainTitle"));
                return;
              }
              createUncertain.mutate();
            }}
          >
            {tr("leader.addUncertain")}
          </button>
        </Card>
      </Section>

      <Section title={tr("common.reworkSection")}>
        <Card>
          <p className="text-xs text-[var(--dim)]">{tr("common.reworkNote")}</p>
          <ReworkRateLine state={props.state} projectId={props.projectId} />
          <div className="mt-2">
            <ReworkRecordForm
              state={props.state}
              memberId={props.meId}
              projectId={props.projectId}
            />
          </div>
        </Card>
      </Section>
    </div>
  );
}

/* ---------------- Approvals ---------------- */

function approvalMeta(state: State, a: Approval): string {
  const project = state.projects.find((p) => p.id === a.projectId)?.name ?? "?";
  const group = a.groupId != null ? state.groups.find((g) => g.id === a.groupId)?.name : null;
  const by = a.requestedById != null ? state.members.find((m) => m.id === a.requestedById)?.name : null;
  return [
    project,
    group ? i18nT("leader.metaPack", { name: group }) : i18nT("common.pool"),
    a.kind === "task" && a.volume && a.difficulty
      ? i18nT("ui.metaVolDiff", {
          vol: volumeLabels()[a.volume],
          diff: difficultyLabels()[a.difficulty],
        })
      : null,
    a.buckets != null
      ? a.kind === "task"
        ? i18nT("leader.metaInitial", { v: fmtB(a.buckets) })
        : i18nT("leader.metaBudget", { v: fmtB(a.buckets) })
      : null,
    a.requiredSkills.length > 0
      ? i18nT("common.skillTags", { tags: a.requiredSkills.join(", ") })
      : null,
    by ? i18nT("leader.metaRequestedBy", { name: by }) : null,
  ]
    .filter((p) => p != null)
    .join(getLang() === "ja" ? "／" : " / ");
}

function PendingApprovalCard(props: {
  state: State;
  approval: Approval;
  deciderId: string;
  onError: (msg: string) => void;
}) {
  const { t } = useLang();
  const refresh = useRefresh();
  const a = props.approval;
  const [comment, setComment] = useState("");
  const resolve = useMutation({
    mutationFn: async (approve: boolean) =>
      await api.resolveApproval({
        id: a.id,
        approve,
        comment: comment.trim() === "" ? null : comment.trim(),
        decidedById: props.deciderId === "" ? null : Number(props.deciderId),
      }),
    onSuccess: () => {
      refresh();
      setComment("");
    },
    onError: (e) => props.onError(e.message),
  });
  return (
    <Card>
      <p className="text-sm font-bold text-[var(--text)]">
        {a.kind === "task" ? t("leader.kindTaskAdd") : t("leader.kindUncertainAdd")}
        {t("ui.colon")}
        {a.title}
        <span className="ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--accent-ink)]">
          {approvalStatusLabels()[a.status]}
        </span>
        <ApprovalWaitingBadge state={props.state} approval={a} />
      </p>
      <p className="mt-0.5 text-xs text-[var(--dim)]">{approvalMeta(props.state, a)}</p>
      <CriteriaText
        label={a.completionCriteria ? t("common.completionCriteriaLine", { text: a.completionCriteria }) : ""}
        text={a.completionCriteria}
      />
      <ApprovalHistory state={props.state} approval={a} />
      <label className="mt-3 block">
        <span className="text-xs text-[var(--dim)]">{t("leader.decisionComment")}</span>
        <textarea
          {...FIELDS.resolveApproval.comment}
          aria-label={t("leader.decisionCommentAria", { title: a.title })}
          className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder={t("leader.decisionCommentPh")}
        />
      </label>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={resolve.isPending}
          onClick={() => resolve.mutate(true)}
        >
          {t("leader.approve")}
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)] disabled:opacity-50"
          disabled={resolve.isPending}
          onClick={() => resolve.mutate(false)}
        >
          {t("leader.reject")}
        </button>
      </div>
    </Card>
  );
}

export function ApprovalsView(props: { state: State }) {
  const { t } = useLang();
  const [err, setErr] = useState<string | null>(null);
  const leaders = props.state.members.filter((m) => m.role === "leader");
  const deciderOptions = leaders.length > 0 ? leaders : props.state.members;
  const [deciderId, setDeciderId] = useState<string>(
    deciderOptions[0] ? String(deciderOptions[0].id) : "",
  );
  const pending = props.state.approvals.filter((a) => a.status === "pending");
  const history = props.state.approvals
    .filter((a) => a.status !== "pending")
    .slice()
    .reverse();
  return (
    <div>
      <Section title={t("leader.pendingSection")}>
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="text-xs text-[var(--dim)]">{t("leader.decider")}</span>
            <select
              aria-label={t("leader.deciderAria")}
              className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              value={deciderId}
              onChange={(e) => setDeciderId(e.target.value)}
            >
              {deciderOptions.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <p className="text-xs text-[var(--dim)]">{t("leader.approvalsNote")}</p>
        </div>
        <ErrText text={err} />
        {pending.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">{t("leader.noPending")}</p>
        ) : (
          <div className="space-y-2">
            {pending.map((a) => (
              <PendingApprovalCard
                key={a.id}
                state={props.state}
                approval={a}
                deciderId={deciderId}
                onError={setErr}
              />
            ))}
          </div>
        )}
      </Section>
      {history.length > 0 ? (
        <Section title={t("leader.historySection")}>
          <div className="space-y-2">
            {history.map((a) => (
              <Card key={a.id}>
                <p className="text-sm font-bold text-[var(--text)]">
                  {a.kind === "task" ? t("leader.kindTaskAdd") : t("leader.kindUncertainAdd")}
                  {t("ui.colon")}
                  {a.title}
                  <span
                    className={`ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
                      a.status === "approved" ? "text-[var(--ok)]" : "text-[var(--danger)]"
                    }`}
                  >
                    {approvalStatusLabels()[a.status]}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">{approvalMeta(props.state, a)}</p>
                <CriteriaText
                  label={a.completionCriteria ? t("common.completionCriteriaLine", { text: a.completionCriteria }) : ""}
                  text={a.completionCriteria}
                />
                <ApprovalHistory state={props.state} approval={a} />
              </Card>
            ))}
          </div>
        </Section>
      ) : null}
    </div>
  );
}


/* ---------------- Lightning lines ---------------- */

export function LightningView(props: { state: State; projectId: number }) {
  const { t } = useLang();
  const [refDate, setRefDate] = useState(todayStr());
  const groups = orderPacksByChain(
    props.state.groups.filter((g) => g.projectId === props.projectId),
  );
  if (groups.length === 0) {
    return <p className="mt-6 text-sm text-[var(--dim)]">{t("common.noPacks")}</p>;
  }
  return (
    <div>
      <p className="mt-4 text-sm text-[var(--dim)]">{t("leader.lightningIntro")}</p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{t("common.refDate")}</span>
          <input
            aria-label={t("common.refDateAria")}
            type="date"
            className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={refDate}
            onChange={(e) => {
              if (e.target.value) setRefDate(e.target.value);
            }}
          />
        </label>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
          onClick={() => setRefDate(todayStr())}
        >
          {t("common.backToToday")}
        </button>
      </div>
      {groups.map((g) => {
        const sum = groupFrameSum(props.state.tasks, g.id);
        const readiness = packReadiness(props.state, g);
        const predName =
          g.predecessorId != null
            ? (props.state.groups.find((x) => x.id === g.predecessorId)?.name ?? null)
            : null;
        return (
          <Section
            key={g.id}
            title={g.name}
            right={
              <span className="num text-xs text-[var(--dim)]">
                {t("leader.frameTotalLine", { frame: fmtB(g.frame), sum: fmtB(sum) })}
                {g.dueDate ? t("leader.dueFrag", { date: g.dueDate }) : ""}
                {predName ? t("leader.predFrag", { name: predName }) : ""}
                {readiness.done
                  ? t("leader.doneFrag")
                  : readiness.ready
                    ? ""
                    : t("leader.waitingFrag", { name: readiness.waitingOn ?? "" })}
              </span>
            }
          >
            <Card>
              <GanttProgressChart
                rows={taskGanttRows(props.state, g, refDate)}
                refDate={refDate}
                onRefDateChange={setRefDate}
                hideDateControl
                calendarDays={props.state.calendarDays}
                emptyText={t("leader.packNoTasks")}
              />
            </Card>
          </Section>
        );
      })}
    </div>
  );
}

/* ---------------- Data export / import (leader only) ---------------- */

function DataTransferCard() {
  const { t } = useLang();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleFile = async (file: File) => {
    setErr(null);
    setDone(false);
    const text = await file.text();
    if (!window.confirm(t("leader.dataImportConfirm"))) return;
    setBusy(true);
    try {
      // Send the parsed document with the UI language attached so the
      // server can localize its error messages; unparseable files go
      // as-is and are rejected by the server.
      let body = text;
      try {
        const parsed: unknown = JSON.parse(text);
        if (parsed != null && typeof parsed === "object" && !Array.isArray(parsed)) {
          body = JSON.stringify({
            ...(parsed as Record<string, unknown>),
            lang: readStoredLang(),
          });
        }
      } catch {
        // keep the raw body
      }
      const res = await fetch("./import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data != null &&
          typeof data === "object" &&
          "error" in data &&
          typeof (data as { error: unknown }).error === "string"
            ? (data as { error: string }).error
            : `Request failed: ${res.status}`;
        throw new Error(message);
      }
      // The import wiped all sessions, including this one: say so and
      // reload into the login (or initial-setup) screen.
      setDone(true);
      window.setTimeout(() => window.location.reload(), 1500);
    } catch (e) {
      setErr(t("leader.dataImportFailed", { msg: e instanceof Error ? e.message : String(e) }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <p className="text-sm text-[var(--dim)]">{t("leader.dataExportNote")}</p>
      <div className="mt-2">
        <a
          href="./export"
          className="inline-block rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)]"
        >
          {t("leader.dataExportButton")}
        </a>
      </div>
      <p className="mt-4 text-sm text-[var(--dim)]">{t("leader.dataImportNote")}</p>
      <div className="mt-2">
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) void handleFile(file);
          }}
        />
        <button
          type="button"
          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] disabled:opacity-50"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
        >
          {t("leader.dataImportButton")}
        </button>
      </div>
      {done ? (
        <p className="mt-2 text-sm text-[var(--ok)]">{t("leader.dataImportDone")}</p>
      ) : null}
      <ErrText text={err} />
    </Card>
  );
}

/* ---------------- Project (EVM) ---------------- */

/** Per-category EVM roll-up: sums the per-pack EVM of each category's packs. Renders nothing while no pack in the project carries a category. */
function CategoryEvmTable(props: { state: State; projectId: number }) {
  const { t } = useLang();
  const hasCategory = props.state.groups.some(
    (g) => g.projectId === props.projectId && g.category != null,
  );
  if (!hasCategory) return null;
  const rows = categoryEvms(props.state, props.projectId, todayStr());
  const headBase =
    "border border-[var(--border)] bg-[var(--surface-alt)] px-2 py-1.5 text-center text-xs text-[var(--dim)]";
  const cellBase =
    "num border border-[var(--border)] px-2 py-1.5 text-center text-sm text-[var(--text)]";
  return (
    <div className="mt-4">
      <h3 className="text-sm font-bold text-[var(--text)]">{t("leader.evmByCategory")}</h3>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full border-collapse" style={{ minWidth: 560 }}>
          <thead>
            <tr>
              <th className={`${headBase} text-left`}>{t("leader.category")}</th>
              <th className={headBase}>{t("ui.evmBac")}</th>
              <th className={headBase}>{t("ui.evmPv")}</th>
              <th className={headBase}>{t("ui.evmEv")}</th>
              <th className={headBase}>{t("ui.evmAc")}</th>
              <th className={headBase}>{t("ui.evmSpi")}</th>
              <th className={headBase}>{t("ui.evmCpi")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.category ?? "__uncategorized__"}>
                <th className="border border-[var(--border)] px-2 py-1.5 text-left text-sm font-bold text-[var(--text)]">
                  {r.category ?? t("leader.uncategorized")}
                </th>
                <td className={cellBase}>{fmtB(r.evm.bac)}</td>
                <td className={cellBase}>{fmtB(r.evm.pv)}</td>
                <td className={cellBase}>{fmtB(r.evm.ev)}</td>
                <td className={cellBase}>{fmtB(r.evm.ac)}</td>
                <td className={cellBase}>{fmtRatio(r.evm.spi)}</td>
                <td className={cellBase}>{fmtRatio(r.evm.cpi)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ProjectView(props: { state: State; projectId: number; showDataTransfer?: boolean }) {
  const { t } = useLang();
  const [refDate, setRefDate] = useState(todayStr());
  const groups = orderPacksByChain(
    props.state.groups.filter((g) => g.projectId === props.projectId),
  );
  const today = todayStr();
  const hasChain = groups.some((g) => g.predecessorId != null);
  return (
    <div>
      <Section title={t("leader.evmSection")}>
        <EvmPanel state={props.state} projectId={props.projectId} />
        <CategoryEvmTable state={props.state} projectId={props.projectId} />
      </Section>
      <Section title={t("leader.lightningProject")}>
        <Card>
          <GanttProgressChart
            rows={packGanttRows(props.state, props.projectId, refDate)}
            refDate={refDate}
            onRefDateChange={setRefDate}
            calendarDays={props.state.calendarDays}
            emptyText={t("common.noPacks")}
          />
          <p className="mt-2 text-xs text-[var(--dim)]">{t("leader.projectLightningNote")}</p>
        </Card>
      </Section>
      <Section title={t("leader.packProgress")}>
        {groups.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">{t("common.noPacks")}</p>
        ) : (
          <>
            {hasChain ? (
              <p className="mb-2 text-sm text-[var(--dim)]">
                {t("leader.packChain")}
                {groups.map((g, i) => (
                  <span key={g.id}>
                    {i > 0 ? " → " : ""}
                    <span className="text-[var(--text)]">{g.name}</span>
                  </span>
                ))}
              </p>
            ) : null}
            <div className="space-y-2">
              {groups.map((g) => {
                const tasks = props.state.tasks.filter((t) => t.groupId === g.id);
                const ev = tasks
                  .filter((t) => t.status === "done")
                  .reduce((s, t) => s + (t.preEstimate ?? 0), 0);
                const sum = groupFrameSum(props.state.tasks, g.id);
                const pct = g.frame > 0 ? Math.min(100, Math.round((ev / g.frame) * 100)) : 0;
                const overdue =
                  g.dueDate != null && g.dueDate < today && tasks.some((t) => t.status !== "done" && t.status !== "closed");
                const readiness = packReadiness(props.state, g);
                const predName =
                  g.predecessorId != null
                    ? (props.state.groups.find((x) => x.id === g.predecessorId)?.name ?? null)
                    : null;
                return (
                  <Card key={g.id}>
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <span className="font-bold text-[var(--text)]">{g.name}</span>
                      <span className="num text-sm text-[var(--dim)]">
                        {t("leader.evFramePct", { ev: fmtB(ev), frame: fmtB(g.frame), pct })}
                      </span>
                      {g.dueDate ? (
                        <span className={`text-sm ${overdue ? "font-bold text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                          {t("leader.dueLine", { date: g.dueDate })}
                          {overdue ? t("leader.overdueFrag") : ""}
                        </span>
                      ) : null}
                      {predName ? (
                        <span className="text-sm text-[var(--dim)]">
                          {t("leader.predLine", { name: predName })}
                        </span>
                      ) : null}
                      {readiness.done ? (
                        <span className="text-sm font-bold text-[var(--ok)]">{t("leader.badgeDone")}</span>
                      ) : !readiness.ready ? (
                        <span className="text-sm font-bold text-[var(--danger)]">
                          {t("leader.badgeWaiting", { name: readiness.waitingOn ?? "" })}
                        </span>
                      ) : predName ? (
                        <span className="text-sm text-[var(--ok)]">{t("leader.badgeCanStart")}</span>
                      ) : null}
                      {sum > g.frame ? (
                        <span className="text-sm font-bold text-[var(--danger)]">{t("leader.overFrame")}</span>
                      ) : null}
                    </div>
                    <CriteriaText
                      label={g.acceptanceCriteria ? t("common.acceptanceCriteriaLine", { text: g.acceptanceCriteria }) : ""}
                      text={g.acceptanceCriteria}
                    />
                    <ForecastLine state={props.state} group={g} />
                    <ReworkRateLine
                      state={props.state}
                      projectId={props.projectId}
                      groupId={g.id}
                    />
                    <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-[var(--surface-alt)]">
                      <div
                        className="h-full rounded-full bg-[var(--accent)]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </Card>
                );
              })}
            </div>
          </>
        )}
      </Section>
      {props.showDataTransfer ? (
        <Section title={t("leader.dataSection")}>
          <DataTransferCard />
        </Section>
      ) : null}
    </div>
  );
}

/* ---------------- Members ---------------- */

/* ---------------- Member management ---------------- */

function MemberPasswordForm(props: { memberId: number }) {
  const { t } = useLang();
  const refresh = useRefresh();
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const setPw = useMutation({
    mutationFn: async () =>
      await api.setMemberPassword({ memberId: props.memberId, password }),
    onSuccess: () => {
      refresh();
      setPassword("");
      setSaved(true);
    },
    onError: (e) => {
      setSaved(false);
      setErr(e.message);
    },
  });
  return (
    <div className="mt-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="password"
          aria-label={t("auth.passwordLabel")}
          placeholder={t("auth.newPasswordPlaceholder")}
          className="w-56 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setSaved(false);
          }}
        />
        <button
          type="button"
          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text)] disabled:opacity-50"
          disabled={password.length < 6 || setPw.isPending}
          onClick={() => {
            setErr(null);
            setSaved(false);
            setPw.mutate();
          }}
        >
          {t("auth.setPasswordButton")}
        </button>
        {saved ? (
          <span className="text-xs text-[var(--dim)]">{t("auth.passwordSaved")}</span>
        ) : null}
      </div>
      <ErrText text={err} />
    </div>
  );
}

function MemberEditForm(props: { member: Member; onDone: () => void }) {
  const { t } = useLang();
  const refresh = useRefresh();
  const m = props.member;
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState(m.name);
  const [role, setRole] = useState<"leader" | "member">(m.role);
  const [skills, setSkills] = useState(m.skills.join(", "));
  const save = useMutation({
    mutationFn: async () =>
      await api.updateMember({
        id: m.id,
        name: name.trim(),
        role,
        skills: parseSkillsInput(skills),
      }),
    onSuccess: () => {
      refresh();
      props.onDone();
    },
    onError: (e) => setErr(e.message),
  });
  return (
    <div className="mt-2 rounded-md bg-[var(--surface-alt)] p-2">
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{t("common.nameLabel")}</span>
          <input
            {...FIELDS.updateMember.name}
            aria-label={t("app.memberName")}
            className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">{t("common.roleLabel")}</span>
          <select
            aria-label={t("common.roleLabel")}
            className="mt-0.5 min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={role}
            onChange={(e) => setRole(e.target.value as "leader" | "member")}
          >
            <option value="member">{t("common.member")}</option>
            <option value="leader">{t("common.leader")}</option>
          </select>
        </label>
        <SkillsInput
          label={t("common.skillsLabel")}
          value={skills}
          onChange={setSkills}
          name={FIELDS.updateMember.skills.name}
        />
      </div>
      <ErrText text={err} />
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={!name.trim() || save.isPending}
          onClick={() => save.mutate()}
        >
          {t("common.save")}
        </button>
        <button
          type="button"
          className="min-h-[44px] rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)]"
          onClick={props.onDone}
        >
          {t("common.cancel")}
        </button>
      </div>
    </div>
  );
}

export function MembersView(props: { state: State }) {
  const { t } = useLang();
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<"leader" | "member">("member");
  const [skills, setSkills] = useState("");
  const [editMemberId, setEditMemberId] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const add = useMutation({
    mutationFn: async () =>
      await api.createMember({ name: name.trim(), role, skills: parseSkillsInput(skills) }),
    onSuccess: () => {
      refresh();
      setName("");
      setSkills("");
    },
    onError: (e) => setErr(e.message),
  });
  const del = useMutation({
    mutationFn: async (id: number) => await api.deleteMember({ id }),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const selected =
    props.state.members.find((m) => m.id === selectedId) ?? props.state.members[0] ?? null;
  return (
    <div>
      <Section title={t("leader.membersSection")}>
        <Card>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.nameLabel")}</span>
              <input
                {...FIELDS.createMember.name}
                aria-label={t("app.memberName")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.roleLabel")}</span>
              <select
                aria-label={t("common.roleLabel")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={role}
                onChange={(e) => setRole(e.target.value as "leader" | "member")}
              >
                <option value="member">{t("common.member")}</option>
                <option value="leader">{t("common.leader")}</option>
              </select>
            </label>
            <SkillsInput
              label={t("common.skillsLabel")}
              value={skills}
              onChange={setSkills}
              name={FIELDS.createMember.skills.name}
            />
          </div>
          <ErrText text={err} />
          <button
            type="button"
            className="mt-2 min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!name.trim() || add.isPending}
            onClick={() => {
              if (!name.trim()) {
                setErr(t("leader.enterName"));
                return;
              }
              add.mutate();
            }}
          >
            {t("common.add")}
          </button>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {props.state.members.map((m) => (
              <li key={m.id} className="py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className={`text-sm ${selected?.id === m.id ? "font-bold text-[var(--text)]" : "text-[var(--accent-ink)] underline"}`}
                    onClick={() => setSelectedId(m.id)}
                  >
                    {m.name}
                  </button>
                  <span className="text-xs text-[var(--dim)]">
                    {m.role === "leader" ? t("common.leader") : t("common.member")}
                  </span>
                  <span className="text-xs text-[var(--dim)]">
                    {m.hasPassword ? t("auth.passwordSet") : t("auth.passwordNotSet")}
                  </span>
                  <SkillTagsBadge skills={m.skills} />
                  <button
                    type="button"
                    className="ml-auto min-h-[44px] px-2 text-xs text-[var(--accent-ink)] underline"
                    aria-expanded={editMemberId === m.id}
                    onClick={() => setEditMemberId(editMemberId === m.id ? null : m.id)}
                  >
                    {t("leader.memberEdit")}
                  </button>
                  <button
                    type="button"
                    className="min-h-[44px] px-2 text-xs text-[var(--danger)]"
                    onClick={() => del.mutate(m.id)}
                  >
                    {t("common.delete")}
                  </button>
                </div>
                {editMemberId === m.id ? (
                  <MemberEditForm member={m} onDone={() => setEditMemberId(null)} />
                ) : null}
                <MemberPasswordForm memberId={m.id} />
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      {selected ? (
        <>
          <Section title={t("leader.accuracyTitle", { name: selected.name })}>
            <Card>
              <AccuracyChart state={props.state} memberId={selected.id} />
              <p className="mt-2 text-xs text-[var(--dim)]">{t("leader.accuracyNote")}</p>
            </Card>
          </Section>
          <Section title={t("leader.breakdownTitle")}>
            <Card>
              <p className="text-xs font-bold text-[var(--dim)]">{t("leader.byDifficulty")}</p>
              <ul className="mt-1 space-y-1">
                {memberBreakdown(props.state.tasks, selected.id, "difficulty").map((r) => (
                  <li key={r.key} className="num text-sm text-[var(--text)]">
                    {t("leader.breakdownDiffRow", {
                      label: r.label,
                      count: r.count,
                      buckets: fmtB(r.buckets),
                    })}
                    {r.avgRatio != null
                      ? t("leader.breakdownAvg", { avg: r.avgRatio.toFixed(2) })
                      : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-bold text-[var(--dim)]">{t("leader.byVolume")}</p>
              <ul className="mt-1 space-y-1">
                {memberBreakdown(props.state.tasks, selected.id, "volume").map((r) => (
                  <li key={r.key} className="num text-sm text-[var(--text)]">
                    {t("leader.breakdownVolRow", {
                      label: r.label,
                      count: r.count,
                      buckets: fmtB(r.buckets),
                    })}
                    {r.avgRatio != null
                      ? t("leader.breakdownAvg", { avg: r.avgRatio.toFixed(2) })
                      : ""}
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
          <Section title={t("leader.taskHistory")}>
            <Card>
              {props.state.tasks.filter((task) => task.assigneeId === selected.id).length === 0 ? (
                <p className="text-sm text-[var(--dim)]">{t("leader.noAssignedTasks")}</p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {props.state.tasks
                    .filter((task) => task.assigneeId === selected.id)
                    .slice()
                    .reverse()
                    .map((task) => (
                      <li key={task.id} className="py-2">
                        <span className="text-sm text-[var(--text)]">{task.title}</span>
                        <br />
                        <TaskMeta task={task} />
                        <WaitingBadge task={task} />
                        <span className="text-xs text-[var(--dim)]">
                          {task.plannedDate ? `${t("ui.metaSep")}${task.plannedDate}` : ""}
                          {task.status ? `${t("ui.metaSep")}${statusLabels()[task.status]}` : ""}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </Card>
          </Section>
        </>
      ) : null}
    </div>
  );
}

/* ---------------- Working calendar ---------------- */

type CalKind = "holiday" | "dayoff" | "working";

export function CalendarView(props: { state: State }) {
  const { lang, t } = useLang();
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const today = todayStr();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [tapKind, setTapKind] = useState<"holiday" | "dayoff">("dayoff");
  const [addDate, setAddDate] = useState("");
  const [addKind, setAddKind] = useState<CalKind>("dayoff");
  const days = props.state.calendarDays;
  const setDay = useMutation({
    mutationFn: async (args: { date: string; kind: CalKind | null }) =>
      await api.setCalendarDay(args),
    onSuccess: refresh,
    onError: (e) => setErr(e.message),
  });
  const parts = month.split("-").map(Number);
  const y = parts[0] ?? 2026;
  const m = parts[1] ?? 1;
  const firstDow = new Date(y, m - 1, 1).getDay();
  const daysInMonth = new Date(y, m, 0).getDate();
  const cells: Array<string | null> = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from(
      { length: daysInMonth },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
  const shiftMonth = (delta: number) => {
    const d = new Date(y, m - 1 + delta, 1);
    setMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };
  const onTap = (date: string) => {
    const override = days.find((d) => d.date === date);
    if (override) setDay.mutate({ date, kind: null });
    else if (!isWorkingDay(days, date)) setDay.mutate({ date, kind: "working" });
    else setDay.mutate({ date, kind: tapKind });
  };
  const sortedOverrides = days.slice().sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div>
      <Section title={t("cal.section")}>
        <Card>
          <p className="text-xs text-[var(--dim)]">{t("cal.note")}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label={t("cal.prevMonth")}
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => shiftMonth(-1)}
            >
              ←
            </button>
            <span className="num text-sm font-bold text-[var(--text)]">
              {t("cal.monthLabel", { y, m, month: MONTH_NAMES_EN[m - 1] ?? "" })}
            </span>
            <button
              type="button"
              aria-label={t("cal.nextMonth")}
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => shiftMonth(1)}
            >
              →
            </button>
            <div className="ml-auto flex items-center gap-1" role="group" aria-label={t("cal.tapKindGroup")}>
              <span className="text-xs text-[var(--dim)]">{t("cal.tapSets")}</span>
              {(["dayoff", "holiday"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`rounded-md px-2 py-1 text-xs font-bold ${
                    tapKind === k
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => setTapKind(k)}
                >
                  {dayKindLabels()[k]}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1 text-center">
            {WEEKDAY_NAMES[lang].map((w, i) => (
              <span
                key={w}
                className={`text-xs font-bold ${i === 0 ? "text-[var(--danger)]" : i === 6 ? "text-[var(--accent-ink)]" : "text-[var(--dim)]"}`}
              >
                {w}
              </span>
            ))}
            {cells.map((date, i) =>
              date == null ? (
                <span key={`blank-${i}`} />
              ) : (
                (() => {
                  const kind = dayKind(days, date);
                  const nonWorking = !isWorkingDay(days, date);
                  const label =
                    kind === "holiday"
                      ? t("cal.markHoliday")
                      : kind === "dayoff"
                        ? t("cal.markDayoff")
                        : kind === "working"
                          ? t("cal.markWorking")
                          : kind === "weekend"
                            ? t("cal.markWeekend")
                            : "";
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-label={t("cal.dayAria", {
                        date,
                        label: label || dayKindLabels().working,
                      })}
                      className={`rounded-md px-1 py-1.5 ${
                        nonWorking
                          ? "bg-[var(--surface-alt)]"
                          : kind === "working"
                            ? "border border-[var(--ok)]"
                            : "border border-transparent"
                      } ${date === today ? "ring-2 ring-[var(--accent)]" : ""}`}
                      onClick={() => onTap(date)}
                    >
                      <span
                        className={`num block text-sm ${
                          kind === "holiday"
                            ? "font-bold text-[var(--danger)]"
                            : nonWorking
                              ? "text-[var(--dim)]"
                              : "text-[var(--text)]"
                        }`}
                      >
                        {Number(date.slice(8))}
                      </span>
                      <span className="block text-[10px] text-[var(--dim)]">{label}</span>
                    </button>
                  );
                })()
              ),
            )}
          </div>
          <p className="mt-2 text-xs text-[var(--dim)]">{t("cal.tapHint")}</p>
          <ErrText text={err} />
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("cal.addByDate")}</span>
              <input
                aria-label={t("cal.addDateAria")}
                type="date"
                className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={addDate}
                onChange={(e) => setAddDate(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.kindLabel")}</span>
              <select
                aria-label={t("cal.addKindAria")}
                className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={addKind}
                onChange={(e) => setAddKind(e.target.value as CalKind)}
              >
                <option value="dayoff">{t("cal.kindDayoff")}</option>
                <option value="holiday">{t("cal.kindHoliday")}</option>
                <option value="working">{t("cal.kindWorking")}</option>
              </select>
            </label>
            <button
              type="button"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
              disabled={!addDate || setDay.isPending}
              onClick={() => {
                if (addDate) setDay.mutate({ date: addDate, kind: addKind });
              }}
            >
              {t("common.add")}
            </button>
          </div>
        </Card>
      </Section>
      {sortedOverrides.length > 0 ? (
        <Section title={t("cal.configured")}>
          <Card>
            <ul className="divide-y divide-[var(--border)]">
              {sortedOverrides.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="num text-sm text-[var(--text)]">{d.date}</span>
                  <select
                    aria-label={t("cal.kindOfAria", { date: d.date })}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
                    value={d.kind}
                    onChange={(e) =>
                      setDay.mutate({ date: d.date, kind: e.target.value as CalKind })
                    }
                  >
                    <option value="dayoff">{t("cal.kindDayoff")}</option>
                    <option value="holiday">{t("cal.kindHoliday")}</option>
                    <option value="working">{t("cal.kindWorking")}</option>
                  </select>
                  <button
                    type="button"
                    className="ml-auto text-xs text-[var(--danger)]"
                    onClick={() => setDay.mutate({ date: d.date, kind: null })}
                  >
                    {t("cal.resetDefault")}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </Section>
      ) : null}
    </div>
  );
}

/* ---------------- Week view (cross-project, read-only) ---------------- */

/**
 * One row per member × the 7 days of the anchor week. A member's
 * bucket is shared across projects, so this view is not tied to the
 * selected project. Cells show filled / capacity per day; the right
 * column totals each member's week and the bottom row totals each day.
 */
export function WeekView(props: { state: State }) {
  const { t } = useLang();
  const [anchor, setAnchor] = useState(todayStr());
  const dates = weekDates(anchor);
  const today = todayStr();
  const members = props.state.members;
  const dayTotals = dates.map((d) =>
    members.reduce((s, m) => s + dayUsed(props.state, m.id, d), 0),
  );
  const weekTotal = dayTotals.reduce((s, n) => s + n, 0);
  const cellBase = "border border-[var(--border)] px-2 py-1.5 text-center";
  const headBase = "border border-[var(--border)] bg-[var(--surface-alt)] px-2 py-1.5";
  return (
    <div>
      <Section
        title={t("leader.weekTitle")}
        right={
          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={t("leader.weekPrev")}
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => setAnchor(shiftDate(anchor, -7))}
            >
              ←
            </button>
            <input
              aria-label={t("leader.weekDate")}
              type="date"
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
              value={anchor}
              onChange={(e) => {
                if (e.target.value) setAnchor(e.target.value);
              }}
            />
            <button
              type="button"
              aria-label={t("leader.weekNext")}
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => setAnchor(shiftDate(anchor, 7))}
            >
              →
            </button>
          </div>
        }
      >
        <Card>
          <p className="text-xs text-[var(--dim)]">{t("leader.weekNote")}</p>
          {members.length === 0 ? (
            <p className="mt-3 text-sm text-[var(--dim)]">{t("leader.weekEmpty")}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr>
                    <th className={`${headBase} text-left`}>{t("leader.weekMember")}</th>
                    {dates.map((d) => {
                      const nonWorking = !isWorkingDay(props.state.calendarDays, d);
                      const isToday = d === today;
                      return (
                        <th
                          key={d}
                          className={`${headBase} text-center ${nonWorking ? "text-[var(--dim)]" : "text-[var(--text)]"}`}
                          style={
                            isToday
                              ? { boxShadow: "inset 0 -3px 0 var(--accent)" }
                              : undefined
                          }
                        >
                          <span className="block text-xs">
                            {weekdayShort(d)}
                            {isToday ? <span className="text-[var(--accent-ink)]"> ●</span> : null}
                          </span>
                          <span className="num block">
                            {Number(d.slice(5, 7))}/{Number(d.slice(8))}
                          </span>
                        </th>
                      );
                    })}
                    <th className={`${headBase} text-center`}>{t("leader.weekTotal")}</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => {
                    const rowTotal = dates.reduce(
                      (s, d) => s + dayUsed(props.state, m.id, d),
                      0,
                    );
                    return (
                      <tr key={m.id}>
                        <th className="border border-[var(--border)] px-2 py-1.5 text-left font-bold text-[var(--text)]">
                          {m.name}
                        </th>
                        {dates.map((d) => {
                          const u = dayUsed(props.state, m.id, d);
                          const cap = capacityFor(props.state, m.id, d);
                          const nonWorking = !isWorkingDay(props.state.calendarDays, d);
                          const isToday = d === today;
                          return (
                            <td
                              key={d}
                              className={`${cellBase} ${
                                u > cap
                                  ? "font-bold text-[var(--danger)]"
                                  : cap === 0
                                    ? "text-[var(--dim)]"
                                    : u > 0
                                      ? "font-bold text-[var(--text)]"
                                      : "text-[var(--text)]"
                              } ${nonWorking ? "bg-[var(--surface-alt)]" : ""}`}
                              style={
                                isToday
                                  ? {
                                      backgroundColor:
                                        "color-mix(in srgb, var(--accent) 10%, var(--surface))",
                                    }
                                  : undefined
                              }
                            >
                              <span className="num">
                                {fmtB(u)}/{fmtB(cap)}
                              </span>
                            </td>
                          );
                        })}
                        <td className={`${cellBase} font-bold text-[var(--text)]`}>
                          <span className="num">{fmtB(rowTotal)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th className={`${headBase} text-left`}>{t("leader.weekTotal")}</th>
                    {dayTotals.map((n, i) => (
                      <td key={dates[i]} className={`${cellBase} font-bold text-[var(--text)]`}>
                        <span className="num">{fmtB(n)}</span>
                      </td>
                    ))}
                    <td className={`${cellBase} font-bold text-[var(--text)]`}>
                      <span className="num">{fmtB(weekTotal)}</span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Card>
      </Section>
    </div>
  );
}
