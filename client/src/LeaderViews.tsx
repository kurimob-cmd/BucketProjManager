// Leader views: group management, approvals, lightning lines, project EVM,
// member management. ProjectView is also used read-only by members.

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";
import {
APPROVAL_STATUS_LABEL,
DIFFICULTY_LABEL,
STATUS_LABEL,
VOLUME_LABEL,
fmtB,
fmtDateTime,
frameChangesOf,
groupFrameSum,
memberBreakdown,
orderPacksByChain,
orderTasksByChain,
packDependents,
packGanttRows,
packReadiness,
taskDependents,
DAY_KIND_LABEL,
dayKind,
isWorkingDay,
taskGanttRows, todayStr,
type Approval,
type Group,
type State,
type Task
} from "./lib";
import {
ACTUAL_OPTIONS,
AccuracyChart,
ApprovalHistory,
BUDGET_OPTIONS,
BucketSelect,
Card,
ESTIMATE_OPTIONS,
ErrText,
EvmPanel,
FIELDS,
GanttProgressChart,
Section,
TaskMeta,
TaskReadinessBadge,
VolumeDifficultySelects,
} from "./ui";

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["state"] });
}

/* ---------------- Group management ---------------- */

function TaskEditForm(props: { state: State; task: Task; onDone: () => void }) {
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
        <span className="text-xs text-[var(--dim)]">タスク名</span>
        <input
          {...FIELDS.updateTask.title}
          aria-label="タスク名"
          className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <VolumeDifficultySelects
          volume={volume}
          difficulty={difficulty}
          onVolume={setVolume}
          onDifficulty={setDifficulty}
        />
        <BucketSelect
          label="事前見積もり（バケット）"
          value={pre}
          onChange={setPre}
          options={ESTIMATE_OPTIONS}
          allowEmpty
        />
        <label className="block">
          <span className="text-xs text-[var(--dim)]">優先順位（小さいほど先）</span>
          <input
            aria-label="優先順位"
            type="number"
            min={1}
            max={999}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">所属（パック／プール）</span>
          <select
            aria-label="所属"
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={groupId}
            onChange={(e) => {
              setGroupId(e.target.value);
              setPred("");
            }}
          >
            <option value="">プール</option>
            {groups.map((g) => (
              <option key={g.id} value={String(g.id)}>
                {g.name}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">先行タスク（同じパック内・任意）</span>
          <select
            aria-label="先行タスク"
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={predValue}
            onChange={(e) => setPred(e.target.value)}
          >
            <option value="">なし（いつでも着手可）</option>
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
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"
          disabled={!title.trim() || save.isPending}
          onClick={() => save.mutate()}
        >
          保存
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
          onClick={props.onDone}
        >
          閉じる
        </button>
        <button
          type="button"
          className="ml-auto rounded-md px-3 py-1.5 text-sm text-[var(--danger)]"
          onClick={() => del.mutate()}
        >
          削除
        </button>
      </div>
    </div>
  );
}

function AddTaskForm(props: { state: State; projectId: number; groupId: number | null }) {
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [volume, setVolume] = useState("medium");
  const [difficulty, setDifficulty] = useState("medium");
  const [pre, setPre] = useState("0.5");
  const [priority, setPriority] = useState("100");
  const [pred, setPred] = useState("");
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
      }),
    onSuccess: () => {
      refresh();
      setTitle("");
      setPred("");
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
        ＋ タスクを追加
      </button>
    );
  }
  return (
    <div className="mt-2 rounded-md bg-[var(--surface-alt)] p-2">
      <label className="block">
        <span className="text-xs text-[var(--dim)]">タスク名（最大1バケットに分割）</span>
        <input
          {...FIELDS.createTask.title}
          aria-label="タスク名"
          className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <VolumeDifficultySelects
          volume={volume}
          difficulty={difficulty}
          onVolume={setVolume}
          onDifficulty={setDifficulty}
        />
        <BucketSelect label="事前見積もり" value={pre} onChange={setPre} options={ESTIMATE_OPTIONS} />
        <label className="block">
          <span className="text-xs text-[var(--dim)]">優先順位</span>
          <input
            aria-label="優先順位"
            type="number"
            min={1}
            max={999}
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
          />
        </label>
        <label className="block">
          <span className="text-xs text-[var(--dim)]">先行タスク（同じパック内・任意）</span>
          <select
            aria-label="先行タスク"
            className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
            value={pred}
            onChange={(e) => setPred(e.target.value)}
          >
            <option value="">なし（いつでも着手可）</option>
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
          className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"
          disabled={!title.trim() || add.isPending}
          onClick={() => {
            if (!title.trim()) {
              setErr("タスク名を入力してください");
              return;
            }
            add.mutate();
          }}
        >
          追加
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--text)]"
          onClick={() => setOpen(false)}
        >
          キャンセル
        </button>
      </div>
    </div>
  );
}

function GroupCard(props: { state: State; group: Group }) {
  const refresh = useRefresh();
  const g = props.group;
  const [err, setErr] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [editTaskId, setEditTaskId] = useState<number | null>(null);
  const [name, setName] = useState(g.name);
  const [frame, setFrame] = useState(String(g.frame));
  const [due, setDue] = useState(g.dueDate ?? "");
  const [pred, setPred] = useState(g.predecessorId != null ? String(g.predecessorId) : "");
  const leaders = props.state.members.filter((m) => m.role === "leader");
  const changerOptions = leaders.length > 0 ? leaders : props.state.members;
  const [changerId, setChangerId] = useState<string>(
    changerOptions[0] ? String(changerOptions[0].id) : "",
  );
  const [frameComment, setFrameComment] = useState("");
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
  const save = useMutation({
    mutationFn: async () =>
      await api.updateGroup({
        id: g.id,
        name: name.trim(),
        frame: Number(frame),
        dueDate: due === "" ? null : due,
        predecessorId: pred === "" ? null : Number(pred),
        changedById: changerId === "" ? null : Number(changerId),
        frameComment: frameComment.trim() === "" ? null : frameComment.trim(),
      }),
    onSuccess: () => {
      refresh();
      setEditing(false);
      setFrameComment("");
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
          枠 {fmtB(g.frame)} ／ 中身の事前見積もり合計 {fmtB(sum)}
        </span>
        {g.dueDate ? <span className="text-sm text-[var(--dim)]">期日 {g.dueDate}</span> : null}
        <span className="text-sm text-[var(--dim)]">
          完了 {doneCount}/{tasks.length}
        </span>
        {predName ? (
          <span className="text-sm text-[var(--dim)]">先行：{predName}</span>
        ) : null}
        {readiness.done ? (
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
            完了
          </span>
        ) : readiness.ready ? (
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--ok)]">
            開始可能
          </span>
        ) : (
          <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--danger)]">
            先行待ち（{readiness.waitingOn}）
          </span>
        )}
        <button
          type="button"
          className="ml-auto text-sm text-[var(--accent-ink)] underline"
          onClick={() => setEditing((v) => !v)}
        >
          パックを編集
        </button>
      </div>
      {over ? (
        <p className="mt-1 rounded-md border border-[var(--danger)] px-2 py-1 text-sm font-bold text-[var(--danger)]">
          枠超過のシグナル：合計 {fmtB(sum)} が枠 {fmtB(g.frame)} を {fmtB(sum - g.frame)} 上回っています
        </p>
      ) : null}
      <div className="mt-1">
        <button
          type="button"
          className="text-xs text-[var(--accent-ink)] underline"
          onClick={() => setShowFrameHistory((v) => !v)}
        >
          枠の変更履歴（{frameChanges.length}件）
        </button>
        {showFrameHistory ? (
          frameChanges.length === 0 ? (
            <p className="mt-1 text-xs text-[var(--dim)]">
              変更履歴はありません。現在の枠 {fmtB(g.frame)} が初期値です（EVMのベースラインは動いていません）。
            </p>
          ) : (
            <ul className="mt-1 space-y-1">
              {frameChanges
                .slice()
                .reverse()
                .map((c) => (
                  <li key={c.id} className="text-xs text-[var(--dim)]">
                    <span className="num font-bold text-[var(--text)]">
                      枠 {fmtB(c.oldFrame)} → {fmtB(c.newFrame)}
                    </span>
                    {c.changedById != null
                      ? `　変更者 ${props.state.members.find((m) => m.id === c.changedById)?.name ?? "?"}`
                      : ""}
                    {`　${fmtDateTime(c.createdAt)}`}
                    {c.comment ? (
                      <>
                        <br />
                        <span className="text-[var(--text)]">「{c.comment}」</span>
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
              <span className="text-xs text-[var(--dim)]">成果物名</span>
              <input
                {...FIELDS.updateGroup.name}
                aria-label="成果物名"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <BucketSelect
              label="枠（総バケット数）"
              value={frame}
              onChange={setFrame}
              options={[0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10]}
            />
            <label className="block">
              <span className="text-xs text-[var(--dim)]">期日</span>
              <input
                aria-label="期日"
                type="date"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">先行パック（完了したら開始できる）</span>
              <select
                aria-label="先行パック"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={pred}
                onChange={(e) => setPred(e.target.value)}
              >
                <option value="">なし（いつでも開始可）</option>
                {predOptions.map((x) => (
                  <option key={x.id} value={String(x.id)}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">枠の変更理由（枠を変える場合・任意）</span>
              <input
                {...FIELDS.updateGroup.frameComment}
                aria-label="枠の変更理由"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={frameComment}
                onChange={(e) => setFrameComment(e.target.value)}
                placeholder="例：中身の合計が枠を超えたため"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">変更者（枠の変更履歴用）</span>
              <select
                aria-label="変更者"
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
          <ErrText text={err} />
          <div className="mt-2 flex gap-2">
            <button
              type="button"
              className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50"
              disabled={!name.trim() || save.isPending}
              onClick={() => save.mutate()}
            >
              保存
            </button>
            <button
              type="button"
              className="ml-auto rounded-md px-3 py-1.5 text-sm text-[var(--danger)]"
              onClick={() => del.mutate()}
            >
              パックを削除（タスクはプールへ）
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
                編集
              </button>
            </div>
            <TaskMeta task={t} />
            <TaskReadinessBadge state={props.state} task={t} />
            {t.assigneeId != null ? (
              <span className="text-xs text-[var(--dim)]">
                　担当 {props.state.members.find((m) => m.id === t.assigneeId)?.name ?? "?"}
                {t.plannedDate ? `・${t.plannedDate}` : ""}
              </span>
            ) : null}
            {editTaskId === t.id ? (
              <TaskEditForm state={props.state} task={t} onDone={() => setEditTaskId(null)} />
            ) : null}
          </li>
        ))}
        {tasks.length === 0 ? (
          <li className="py-2 text-sm text-[var(--dim)]">
            まだ中身がありません。パックの開始直前に、リーダーとメンバーでタスクへ落とし込みます。
          </li>
        ) : null}
      </ul>
      <AddTaskForm state={props.state} projectId={g.projectId} groupId={g.id} />
    </Card>
  );
}

function UncertainRow(props: { state: State; id: number }) {
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const u = props.state.uncertainWorks.find((x) => x.id === props.id);
  const upd = useMutation({
    mutationFn: async (args: { consumed?: number; status?: "active" | "converted" | "done" }) =>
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
          予算 {fmtB(u.budget)} ／ 消費 {fmtB(u.consumed)}
          {u.assigneeId != null
            ? `　担当 ${props.state.members.find((m) => m.id === u.assigneeId)?.name ?? "?"}`
            : ""}
        </span>
        {overBudget && u.status === "active" ? (
          <span className="text-xs font-bold text-[var(--danger)]">
            予算到達：見通しを立てて通常タスクへ変換するか再評価を
          </span>
        ) : null}
      </div>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-xs text-[var(--dim)]">
          消費
          <select
            aria-label={`「${u.title}」の消費バケット`}
            className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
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
        {u.status === "active" ? (
          <>
            <button
              type="button"
              className="rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--text)]"
              onClick={() => upd.mutate({ status: "converted" })}
            >
              通常タスクへ変換済みにする
            </button>
            <button
              type="button"
              className="rounded-md border border-[var(--border)] px-2 py-1 text-xs text-[var(--text)]"
              onClick={() => upd.mutate({ status: "done" })}
            >
              終了
            </button>
          </>
        ) : (
          <span className="text-xs text-[var(--dim)]">
            {u.status === "converted" ? "変換済み" : "終了"}
          </span>
        )}
        <button
          type="button"
          className="ml-auto text-xs text-[var(--danger)]"
          onClick={() => del.mutate()}
        >
          削除
        </button>
      </div>
      <ErrText text={err} />
    </li>
  );
}

export function GroupsView(props: { state: State; projectId: number }) {
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [gName, setGName] = useState("");
  const [gFrame, setGFrame] = useState("3");
  const [gDue, setGDue] = useState("");
  const [gPred, setGPred] = useState("");
  const [uTitle, setUTitle] = useState("");
  const [uBudget, setUBudget] = useState("2");
  const [uGroup, setUGroup] = useState("");
  const groups = orderPacksByChain(
    props.state.groups.filter((g) => g.projectId === props.projectId),
  );
  const poolTasks = orderTasksByChain(
    props.state.tasks.filter((t) => t.projectId === props.projectId && t.groupId == null),
  );
  const uncertains = props.state.uncertainWorks.filter((u) => u.projectId === props.projectId);
  const createGroup = useMutation({
    mutationFn: async () =>
      await api.createGroup({
        projectId: props.projectId,
        name: gName.trim(),
        frame: Number(gFrame),
        dueDate: gDue === "" ? null : gDue,
        predecessorId: gPred === "" ? null : Number(gPred),
      }),
    onSuccess: () => {
      refresh();
      setGName("");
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
      <Section title="パック（成果物）">
        <Card>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">成果物名</span>
              <input
                {...FIELDS.createGroup.name}
                aria-label="成果物名"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gName}
                onChange={(e) => setGName(e.target.value)}
              />
            </label>
            <BucketSelect
              label="枠（総バケット数の当たり）"
              value={gFrame}
              onChange={setGFrame}
              options={[1, 2, 2.5, 3, 3.5, 4, 4.5, 5, 6, 7, 8, 9, 10]}
            />
            <label className="block">
              <span className="text-xs text-[var(--dim)]">期日（パックにだけ付く）</span>
              <input
                aria-label="期日"
                type="date"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gDue}
                onChange={(e) => setGDue(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">先行パック（任意）</span>
              <select
                aria-label="先行パック"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={gPred}
                onChange={(e) => setGPred(e.target.value)}
              >
                <option value="">なし（いつでも開始可）</option>
                {groups.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    {g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ErrText text={err} />
          <button
            type="button"
            className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            disabled={!gName.trim() || createGroup.isPending}
            onClick={() => {
              if (!gName.trim()) {
                setErr("成果物名を入力してください");
                return;
              }
              createGroup.mutate();
            }}
          >
            パックを作成
          </button>
        </Card>
        {groups.map((g) => (
          <GroupCard key={g.id} state={props.state} group={g} />
        ))}
        {groups.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--dim)]">
            パックがまだありません。まず成果物と枠だけ作り、中身は開始直前に落とし込みます。
          </p>
        ) : null}
      </Section>

      <Section title="プール（パック未割当のタスク）">
        <Card>
          {poolTasks.length === 0 ? (
            <p className="text-sm text-[var(--dim)]">プールは空です。</p>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {poolTasks.map((t) => (
                <li key={t.id} className="py-2">
                  <div className="flex items-baseline gap-2">
                    <span className="num text-xs text-[var(--dim)]">優先 {t.priority}</span>
                    <span className="text-sm text-[var(--text)]">{t.title}</span>
                    <button
                      type="button"
                      className="ml-auto shrink-0 text-xs text-[var(--accent-ink)] underline"
                      onClick={() => setEditPoolId(editPoolId === t.id ? null : t.id)}
                    >
                      編集
                    </button>
                  </div>
                  <TaskMeta task={t} />
                  <TaskReadinessBadge state={props.state} task={t} />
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

      <Section title="不確実作業（予算制・LOE）">
        <Card>
          <p className="text-xs text-[var(--dim)]">
            見積もりではなく予算で管理します（上限3バケット）。EVMの進捗には含めず、予算消費だけを追います。
          </p>
          {uncertains.length > 0 ? (
            <ul className="divide-y divide-[var(--border)]">
              {uncertains.map((u) => (
                <UncertainRow key={u.id} state={props.state} id={u.id} />
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-[var(--dim)]">不確実作業はありません。</p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">件名（調査など）</span>
              <input
                {...FIELDS.createUncertain.title}
                aria-label="不確実作業の件名"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={uTitle}
                onChange={(e) => setUTitle(e.target.value)}
              />
            </label>
            <BucketSelect label="予算（上限3）" value={uBudget} onChange={setUBudget} options={BUDGET_OPTIONS} />
            <label className="block">
              <span className="text-xs text-[var(--dim)]">所属パック（任意）</span>
              <select
                aria-label="所属パック"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={uGroup}
                onChange={(e) => setUGroup(e.target.value)}
              >
                <option value="">なし</option>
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
            className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            disabled={!uTitle.trim() || createUncertain.isPending}
            onClick={() => {
              if (!uTitle.trim()) {
                setErr("件名を入力してください");
                return;
              }
              createUncertain.mutate();
            }}
          >
            不確実作業を追加
          </button>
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
    group ? `パック「${group}」` : "プール",
    a.kind === "task" && a.volume && a.difficulty
      ? `量${VOLUME_LABEL[a.volume]}・難${DIFFICULTY_LABEL[a.difficulty]}`
      : null,
    a.buckets != null
      ? a.kind === "task"
        ? `事前見積もり ${fmtB(a.buckets)}`
        : `予算 ${fmtB(a.buckets)}`
      : null,
    by ? `申請者 ${by}` : null,
  ]
    .filter((p) => p != null)
    .join("／");
}

function PendingApprovalCard(props: {
  state: State;
  approval: Approval;
  deciderId: string;
  onError: (msg: string) => void;
}) {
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
        {a.kind === "task" ? "タスク追加" : "不確実作業の追加"}：{a.title}
        <span className="ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold text-[var(--accent-ink)]">
          {APPROVAL_STATUS_LABEL[a.status]}
        </span>
      </p>
      <p className="mt-0.5 text-xs text-[var(--dim)]">{approvalMeta(props.state, a)}</p>
      <ApprovalHistory state={props.state} approval={a} />
      <label className="mt-3 block">
        <span className="text-xs text-[var(--dim)]">決裁コメント（任意・否決時は理由を推奨）</span>
        <textarea
          {...FIELDS.resolveApproval.comment}
          aria-label={`「${a.title}」への決裁コメント`}
          className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="例：今の枠では収まらないため、来週のパックで再申請してください"
        />
      </label>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
          disabled={resolve.isPending}
          onClick={() => resolve.mutate(true)}
        >
          承認する
        </button>
        <button
          type="button"
          className="rounded-md border border-[var(--border)] px-4 py-2 text-sm text-[var(--text)] disabled:opacity-50"
          disabled={resolve.isPending}
          onClick={() => resolve.mutate(false)}
        >
          否決する
        </button>
      </div>
    </Card>
  );
}

export function ApprovalsView(props: { state: State }) {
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
      <Section title="承認待ちの追加申請">
        <div className="mb-2 flex flex-wrap items-end gap-2">
          <label className="block">
            <span className="text-xs text-[var(--dim)]">決裁者（記録用）</span>
            <select
              aria-label="決裁者"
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
          <p className="text-xs text-[var(--dim)]">
            申請・決裁のコメントと履歴は残り続け、消えません。否決された申請は申請者が修正して再申請できます。
          </p>
        </div>
        <ErrText text={err} />
        {pending.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">承認待ちはありません。</p>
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
        <Section title="処理済み（履歴）">
          <div className="space-y-2">
            {history.map((a) => (
              <Card key={a.id}>
                <p className="text-sm font-bold text-[var(--text)]">
                  {a.kind === "task" ? "タスク追加" : "不確実作業の追加"}：{a.title}
                  <span
                    className={`ml-2 rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs font-bold ${
                      a.status === "approved" ? "text-[var(--ok)]" : "text-[var(--danger)]"
                    }`}
                  >
                    {APPROVAL_STATUS_LABEL[a.status]}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">{approvalMeta(props.state, a)}</p>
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
  const [refDate, setRefDate] = useState(todayStr());
  const groups = orderPacksByChain(
    props.state.groups.filter((g) => g.projectId === props.projectId),
  );
  if (groups.length === 0) {
    return <p className="mt-6 text-sm text-[var(--dim)]">パックがまだありません。</p>;
  }
  return (
    <div>
      <p className="mt-4 text-sm text-[var(--dim)]">
        パック単位の稲妻線です（ガント形式：縦軸＝タスク、横軸＝日付）。基準日時点の実績で進捗を取り、基準線より左に膨らむ行は遅延、右に出る行は先行です。プロジェクト全体の稲妻線は「プロジェクト」画面（メンバーは「プロジェクト状況」）にあります。
      </p>
      <div className="mt-3 flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="text-xs text-[var(--dim)]">基準日（指定日）</span>
          <input
            aria-label="基準日"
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
          今日に戻す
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
                枠 {fmtB(g.frame)}／合計 {fmtB(sum)}
                {g.dueDate ? `／期日 ${g.dueDate}` : ""}
                {predName ? `／先行 ${predName}` : ""}
                {readiness.done
                  ? "／完了"
                  : readiness.ready
                    ? ""
                    : `／先行待ち（${readiness.waitingOn}）`}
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
                emptyText="このパックにはまだタスクがありません。タスクが落ちてくると行が並びます。"
              />
            </Card>
          </Section>
        );
      })}
    </div>
  );
}

/* ---------------- Project (EVM) ---------------- */

export function ProjectView(props: { state: State; projectId: number }) {
  const [refDate, setRefDate] = useState(todayStr());
  const groups = orderPacksByChain(
    props.state.groups.filter((g) => g.projectId === props.projectId),
  );
  const today = todayStr();
  const hasChain = groups.some((g) => g.predecessorId != null);
  return (
    <div>
      <Section title="EVM（バケット単位）">
        <EvmPanel state={props.state} projectId={props.projectId} />
      </Section>
      <Section title="稲妻線（プロジェクト全体）">
        <Card>
          <GanttProgressChart
            rows={packGanttRows(props.state, props.projectId, refDate)}
            refDate={refDate}
            onRefDateChange={setRefDate}
            calendarDays={props.state.calendarDays}
            emptyText="パックがまだありません。"
          />
          <p className="mt-2 text-xs text-[var(--dim)]">
            行＝パック、帯＝計画期間（配置日〜期日。先行パックがある場合はその完了予定の翌勤務日から）。帯の中の色＝基準日時点のEV進捗（完了タスクの事前見積もり合計 ÷
            枠）。進捗点を結んだ折れ線が稲妻線で、基準線より左に膨らむパックは遅延、右に出るパックは先行です。パックの中身が落ちてきても計画の基準は枠のままです。
          </p>
        </Card>
      </Section>
      <Section title="パックの進捗">
        {groups.length === 0 ? (
          <p className="text-sm text-[var(--dim)]">パックがまだありません。</p>
        ) : (
          <>
            {hasChain ? (
              <p className="mb-2 text-sm text-[var(--dim)]">
                パックの鎖：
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
                        EV {fmtB(ev)} ／ 枠 {fmtB(g.frame)}（{pct}%）
                      </span>
                      {g.dueDate ? (
                        <span className={`text-sm ${overdue ? "font-bold text-[var(--danger)]" : "text-[var(--dim)]"}`}>
                          期日 {g.dueDate}
                          {overdue ? "・超過" : ""}
                        </span>
                      ) : null}
                      {predName ? (
                        <span className="text-sm text-[var(--dim)]">先行：{predName}</span>
                      ) : null}
                      {readiness.done ? (
                        <span className="text-sm font-bold text-[var(--ok)]">完了</span>
                      ) : !readiness.ready ? (
                        <span className="text-sm font-bold text-[var(--danger)]">
                          先行待ち（{readiness.waitingOn}）
                        </span>
                      ) : predName ? (
                        <span className="text-sm text-[var(--ok)]">開始可能</span>
                      ) : null}
                      {sum > g.frame ? (
                        <span className="text-sm font-bold text-[var(--danger)]">枠超過</span>
                      ) : null}
                    </div>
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
    </div>
  );
}

/* ---------------- Members ---------------- */

export function MembersView(props: { state: State }) {
  const refresh = useRefresh();
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [role, setRole] = useState<"leader" | "member">("member");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const add = useMutation({
    mutationFn: async () => await api.createMember({ name: name.trim(), role }),
    onSuccess: () => {
      refresh();
      setName("");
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
      <Section title="メンバー登録">
        <Card>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">名前</span>
              <input
                {...FIELDS.createMember.name}
                aria-label="メンバー名"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">役割</span>
              <select
                aria-label="役割"
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={role}
                onChange={(e) => setRole(e.target.value as "leader" | "member")}
              >
                <option value="member">メンバー</option>
                <option value="leader">リーダー</option>
              </select>
            </label>
          </div>
          <ErrText text={err} />
          <button
            type="button"
            className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
            disabled={!name.trim() || add.isPending}
            onClick={() => {
              if (!name.trim()) {
                setErr("名前を入力してください");
                return;
              }
              add.mutate();
            }}
          >
            追加
          </button>
          <ul className="mt-3 divide-y divide-[var(--border)]">
            {props.state.members.map((m) => (
              <li key={m.id} className="flex items-center gap-2 py-2">
                <button
                  type="button"
                  className={`text-sm ${selected?.id === m.id ? "font-bold text-[var(--text)]" : "text-[var(--accent-ink)] underline"}`}
                  onClick={() => setSelectedId(m.id)}
                >
                  {m.name}
                </button>
                <span className="text-xs text-[var(--dim)]">
                  {m.role === "leader" ? "リーダー" : "メンバー"}
                </span>
                <button
                  type="button"
                  className="ml-auto text-xs text-[var(--danger)]"
                  onClick={() => del.mutate(m.id)}
                >
                  削除
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </Section>

      {selected ? (
        <>
          <Section title={`${selected.name} の見積もり精度（推移）`}>
            <Card>
              <AccuracyChart state={props.state} memberId={selected.id} />
              <p className="mt-2 text-xs text-[var(--dim)]">
                精度は担当した作業の内訳とセットで見ます。難しい・量の多い作業を引き受けた人の数字は荒れやすく、それ自体は悪いことではありません。
              </p>
            </Card>
          </Section>
          <Section title="担当作業の内訳">
            <Card>
              <p className="text-xs font-bold text-[var(--dim)]">難易度別</p>
              <ul className="mt-1 space-y-1">
                {memberBreakdown(props.state.tasks, selected.id, "difficulty").map((r) => (
                  <li key={r.key} className="num text-sm text-[var(--text)]">
                    難易度{r.label}：{r.count}件／{fmtB(r.buckets)}バケット
                    {r.avgRatio != null ? `／実績÷再見積もり平均 ${r.avgRatio.toFixed(2)}` : ""}
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs font-bold text-[var(--dim)]">ボリューム別</p>
              <ul className="mt-1 space-y-1">
                {memberBreakdown(props.state.tasks, selected.id, "volume").map((r) => (
                  <li key={r.key} className="num text-sm text-[var(--text)]">
                    ボリューム{r.label}：{r.count}件／{fmtB(r.buckets)}バケット
                    {r.avgRatio != null ? `／実績÷再見積もり平均 ${r.avgRatio.toFixed(2)}` : ""}
                  </li>
                ))}
              </ul>
            </Card>
          </Section>
          <Section title="担当タスク履歴">
            <Card>
              {props.state.tasks.filter((t) => t.assigneeId === selected.id).length === 0 ? (
                <p className="text-sm text-[var(--dim)]">担当タスクはまだありません。</p>
              ) : (
                <ul className="divide-y divide-[var(--border)]">
                  {props.state.tasks
                    .filter((t) => t.assigneeId === selected.id)
                    .slice()
                    .reverse()
                    .map((t) => (
                      <li key={t.id} className="py-2">
                        <span className="text-sm text-[var(--text)]">{t.title}</span>
                        <br />
                        <TaskMeta task={t} />
                        <span className="text-xs text-[var(--dim)]">
                          {t.plannedDate ? `　${t.plannedDate}` : ""}
                          {t.status ? `　${STATUS_LABEL[t.status]}` : ""}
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
      <Section title="勤務日カレンダー">
        <Card>
          <p className="text-xs text-[var(--dim)]">
            既定では土日が非勤務日です。用途は2つだけ：稲妻線などでの非勤務日の色分けと、パックの開始日などの自動計算で非勤務日を翌勤務日へ送ること。非勤務日でもバケットやタスクは置けますし、その日の容量が自動で0になることもありません。
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-label="前月"
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => shiftMonth(-1)}
            >
              ←
            </button>
            <span className="num text-sm font-bold text-[var(--text)]">
              {y}年{m}月
            </span>
            <button
              type="button"
              aria-label="翌月"
              className="rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--text)]"
              onClick={() => shiftMonth(1)}
            >
              →
            </button>
            <div className="ml-auto flex items-center gap-1" role="group" aria-label="タップで設定する種別">
              <span className="text-xs text-[var(--dim)]">タップで設定：</span>
              {(["dayoff", "holiday"] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`rounded-md px-2 py-1 text-xs font-bold ${
                    tapKind === k
                      ? "bg-[var(--accent)] text-white"
                      : "border border-[var(--border)] text-[var(--text)]"
                  }`}
                  onClick={() => setTapKind(k)}
                >
                  {DAY_KIND_LABEL[k]}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1 text-center">
            {["日", "月", "火", "水", "木", "金", "土"].map((w, i) => (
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
                      ? "祝"
                      : kind === "dayoff"
                        ? "休"
                        : kind === "working"
                          ? "勤務"
                          : kind === "weekend"
                            ? "週末"
                            : "";
                  return (
                    <button
                      key={date}
                      type="button"
                      aria-label={`${date}（${label || "勤務日"}）`}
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
          <p className="mt-2 text-xs text-[var(--dim)]">
            日をタップ：勤務日→選択中の種別で非勤務日に、非勤務日→勤務日に、設定済みの日→既定に戻します。
          </p>
          <ErrText text={err} />
          <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[var(--border)] pt-3">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">日付を指定して追加</span>
              <input
                aria-label="追加する日付"
                type="date"
                className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={addDate}
                onChange={(e) => setAddDate(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">種別</span>
              <select
                aria-label="追加する種別"
                className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={addKind}
                onChange={(e) => setAddKind(e.target.value as CalKind)}
              >
                <option value="dayoff">休日（非勤務日）</option>
                <option value="holiday">祝日（非勤務日）</option>
                <option value="working">勤務日（上書き）</option>
              </select>
            </label>
            <button
              type="button"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
              disabled={!addDate || setDay.isPending}
              onClick={() => {
                if (addDate) setDay.mutate({ date: addDate, kind: addKind });
              }}
            >
              追加
            </button>
          </div>
        </Card>
      </Section>
      {sortedOverrides.length > 0 ? (
        <Section title="設定済みの日">
          <Card>
            <ul className="divide-y divide-[var(--border)]">
              {sortedOverrides.map((d) => (
                <li key={d.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="num text-sm text-[var(--text)]">{d.date}</span>
                  <select
                    aria-label={`${d.date} の種別`}
                    className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-sm text-[var(--text)]"
                    value={d.kind}
                    onChange={(e) =>
                      setDay.mutate({ date: d.date, kind: e.target.value as CalKind })
                    }
                  >
                    <option value="dayoff">休日（非勤務日）</option>
                    <option value="holiday">祝日（非勤務日）</option>
                    <option value="working">勤務日（上書き）</option>
                  </select>
                  <button
                    type="button"
                    className="ml-auto text-xs text-[var(--danger)]"
                    onClick={() => setDay.mutate({ date: d.date, kind: null })}
                  >
                    既定に戻す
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
