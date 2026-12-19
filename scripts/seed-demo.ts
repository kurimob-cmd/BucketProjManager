// Demo data seeder for BucketProjManager.
//
// Inserts a complete sample project ("ECサイト リニューアル") so the app can
// be explored and screenshotted without entering data by hand: 4 packs in a
// finish-to-start chain (要件定義 → 基本設計 → 詳細設計 → 製造・単体テスト),
// 4 people, 36 tasks (done / in-progress / pool), and one uncertain work item.
// Estimates, re-estimates and actuals are arranged so the EVM numbers, the
// project progress line and the trend alerts all show something meaningful
// (SPI 0.82, CPI 0.90, two packs behind schedule, re-estimate trend alert).
//
// Story notes for readers of the demo:
// - Packs carry categories (要件定義書 / 基本設計書 / 詳細設計書) so the
//   per-category EVM roll-up has something to show; 製造・単体テスト stays
//   uncategorized on purpose.
// - 基本設計's due date is already past and 詳細設計 (whose planned window
//   starts the working day after 基本設計's due date) has been started
//   early but is slightly behind, so its lightning-line point sits a
//   little left of the reference line, consistent with its SPI < 1.
// - The remaining days of the current week are filled with pulled tasks
//   for every member, and one member/day is deliberately over capacity
//   (capacity 0.5 with 1.0 assigned) so the week view shows a red cell.
//   Those assignments are all unfinished and planned after the reference
//   day, so they do not move EV / PV / AC or the trend alerts.
//
// All dates are computed relative to the day the script runs, so the demo
// always looks "in progress" no matter when it is seeded.
//
// Every demo member gets the login password "demo" (stored only as a
// Bun.password hash), so the seeded app can be logged into right away.
//
// Usage:
//   bun run seed:demo            # seed an empty database
//   bun run seed:demo -- --force # wipe ALL existing data first, then seed
//
// The database is the same one the server uses (DATABASE_PATH, default
// ./data/app.db). Without --force the script refuses to run on a database
// that already contains a project.

import { and, eq } from "drizzle-orm";
import { db } from "../server/src/db";
import * as schema from "../server/src/schema";

const force = process.argv.includes("--force");

/* ---------- date helpers (local time) ---------- */
const today = new Date();
today.setHours(0, 0, 0, 0);
const addDays = (base: Date, days: number) => {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
};
const fmt = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** "YYYY-MM-DD" n days from today. */
const day = (offset: number) => fmt(addDays(today, offset));
/** created_at value (09:00 local) n days from today. */
const created = (offset: number) => {
  const d = addDays(today, offset);
  d.setHours(9, 0, 0, 0);
  return d;
};

/* ---------- guard / wipe ---------- */
const existing = await db.select({ id: schema.projects.id }).from(schema.projects);
if (existing.length > 0 && !force) {
  console.error(
    "既にプロジェクトが存在するため中止しました。既存データをすべて消して投入する場合は --force を付けてください。",
  );
  process.exit(1);
}
if (force) {
  await db.delete(schema.approvalRounds);
  await db.delete(schema.approvalRequests);
  await db.delete(schema.packFrameChanges);
  await db.delete(schema.reworkRecords);
  await db.delete(schema.uncertainEvents);
  await db.delete(schema.uncertainWorks);
  await db.delete(schema.tasks);
  await db.delete(schema.dayBuckets);
  await db.delete(schema.bucketGroups);
  await db.delete(schema.calendarDays);
  await db.delete(schema.sessions);
  await db.delete(schema.members);
  await db.delete(schema.projects);
}

/* ---------- people & project ---------- */
const BASE = created(-24); // the project "started" 24 days ago
const [project] = await db
  .insert(schema.projects)
  .values({ name: "ECサイト リニューアル", createdAt: BASE })
  .returning({ id: schema.projects.id });
const pid = project!.id;

const DEMO_PASSWORD_HASH = await Bun.password.hash("demo");

async function member(name: string, role: "leader" | "member", skills: string[]) {
  const [row] = await db
    .insert(schema.members)
    .values({
      name,
      role,
      skills: JSON.stringify(skills),
      passwordHash: DEMO_PASSWORD_HASH,
      createdAt: BASE,
    })
    .returning({ id: schema.members.id });
  return row!.id;
}
const sato = await member("佐藤 健", "leader", ["設計", "レビュー"]);
const suzuki = await member("鈴木 葵", "member", ["React", "設計"]);
const takahashi = await member("高橋 蓮", "member", ["SQL", "API"]);
const tanaka = await member("田中 美咲", "member", ["テスト", "React"]);

/* ---------- packs (finish-to-start chain) ---------- */
async function pack(
  name: string,
  frame: number,
  dueOffset: number,
  predecessorId: number | null,
  category: string | null = null,
  acceptanceCriteria: string | null = null,
) {
  const [row] = await db
    .insert(schema.bucketGroups)
    .values({
      projectId: pid,
      name,
      frame,
      dueDate: day(dueOffset),
      predecessorId,
      category,
      acceptanceCriteria,
      createdAt: BASE,
    })
    .returning({ id: schema.bucketGroups.id });
  return row!.id;
}
// 基本設計's due date is in the past: the pack is past due and behind.
// 詳細設計's planned window starts on the next working day after
// 基本設計's due date — the Monday after that Friday, since weekends
// are non-working — and its due date is placed so the window spans
// 9 days: with EV 2 / frame 10 its lightning point lands ~1.2 days
// behind the reference line, matching its SPI of 0.67. (Pack due dates
// never feed the EVM numbers, which come from the tasks' planned
// dates, so BAC/PV/EV/AC are unaffected by this placement.)
const g1 = await pack("要件定義", 5, -8, null, "要件定義書");
const g2 = await pack("基本設計", 8, -5, g1, "基本設計書");
const g3 = await pack(
  "詳細設計",
  10,
  6,
  g2,
  "詳細設計書",
  "詳細設計書のレビュー承認が済み、製造に着手できる状態になっている",
);
const g4 = await pack("製造・単体テスト", 12, 20, g3);

/* ---------- tasks ---------- */
type Vol = "small" | "medium" | "large";
type Dif = "low" | "medium" | "high";
interface TaskSpec {
  title: string;
  pre: number;
  completionCriteria?: string;
  requiredSkills?: string[];
  volume?: Vol;
  difficulty?: Dif;
  createdOffset: number;
  status?: "pool" | "assigned" | "done";
  assigneeId?: number;
  plannedOffset?: number;
  reEstimate?: number;
  actual?: number;
  completedOffset?: number;
}

async function addTask(groupId: number | null, spec: TaskSpec) {
  const [row] = await db.insert(schema.tasks).values({
    projectId: pid,
    groupId,
    title: spec.title,
    completionCriteria: spec.completionCriteria ?? null,
    requiredSkills: spec.requiredSkills ? JSON.stringify(spec.requiredSkills) : null,
    volume: spec.volume ?? "medium",
    difficulty: spec.difficulty ?? "medium",
    preEstimate: spec.pre,
    reEstimate: spec.reEstimate ?? null,
    actual: spec.actual ?? null,
    status: spec.status ?? "pool",
    assigneeId: spec.assigneeId ?? null,
    plannedDate: spec.plannedOffset != null ? day(spec.plannedOffset) : null,
    completedDate: spec.completedOffset != null ? day(spec.completedOffset) : null,
    priority: 100,
    createdAt: created(spec.createdOffset),
  }).returning({ id: schema.tasks.id });
  return row!.id;
}
const done = (
  title: string,
  pre: number,
  assigneeId: number,
  plannedOffset: number,
  reEstimate: number,
  actual: number,
  completedOffset: number,
  extra: Partial<TaskSpec> = {},
): TaskSpec => ({
  title,
  pre,
  assigneeId,
  plannedOffset,
  reEstimate,
  actual,
  completedOffset,
  status: "done",
  createdOffset: -24,
  ...extra,
});

// 要件定義 (frame 5) — all done, pack complete.
for (const t of [
  done("ヒアリング実施・整理", 1.0, suzuki, -16, 1.0, 1.0, -15),
  done("要件定義書ドラフト作成", 1.0, takahashi, -12, 1.0, 1.0, -11, { volume: "large" }),
  done("画面遷移の洗い出し", 0.5, tanaka, -11, 0.5, 0.5, -10),
  done("業務フロー整理", 1.0, suzuki, -10, 1.5, 1.5, -9, { volume: "large" }),
  done("要件レビュー・修正", 1.0, takahashi, -9, 1.0, 1.0, -8),
  done("合意形成・サインオフ", 0.5, tanaka, -8, 0.5, 0.5, -8),
]) await addTask(g1, t);

// 基本設計 (frame 8) — 2 done (EV 2 = 25%, behind), 1 in progress, rest pool.
const screenDesignTaskId = await addTask(
  g2,
  done("画面設計（トップ・一覧）", 1.0, suzuki, -4, 1.5, 1.0, -4, { createdOffset: -9 }),
);
await addTask(
  g2,
  done("画面設計（詳細・カート）", 1.0, takahashi, -3, 1.5, 1.5, -2, { createdOffset: -9 }),
);
await addTask(g2, {
  title: "DB設計（ER図・テーブル定義）",
  completionCriteria: "ER図とテーブル定義書がレビュー承認済みで、マイグレーションが通る",
  pre: 1.0,
  volume: "large",
  difficulty: "high",
  status: "assigned",
  assigneeId: suzuki,
  plannedOffset: 0,
  reEstimate: 1.0,
  createdOffset: -9,
});
for (const t of [
  { title: "API設計", pre: 1.0, difficulty: "high" as Dif, requiredSkills: ["API", "SQL"] },
  { title: "外部連携方式の検討", pre: 0.5 },
  { title: "セキュリティ設計", pre: 1.0, difficulty: "high" as Dif, requiredSkills: ["セキュリティ"] },
  { title: "性能・方式設計", pre: 1.0, difficulty: "high" as Dif },
  { title: "基本設計書レビュー", pre: 1.0 },
  { title: "非機能要件の整理", pre: 0.5 },
]) await addTask(g2, { ...t, createdOffset: -9 });

// 詳細設計 (frame 10) — started early (先行着手): 2 done inside its planned
// window but behind the pace (EV 2), 1 in progress, rest pool.
for (const t of [
  done("詳細設計（認証）", 1.0, takahashi, -3, 1.5, 1.0, -2, { difficulty: "high", createdOffset: -9 }),
  done("詳細設計（商品・在庫）", 1.0, tanaka, -2, 1.5, 1.0, -1, { createdOffset: -9 }),
]) await addTask(g3, t);
await addTask(g3, {
  title: "詳細設計（決済連携）",
  pre: 1.0,
  difficulty: "high",
  status: "assigned",
  assigneeId: takahashi,
  plannedOffset: 0,
  reEstimate: 1.0,
  createdOffset: -9,
});
for (const t of [
  { title: "詳細設計（バッチ処理）", pre: 1.0 },
  { title: "エラー設計・例外方針", pre: 0.5 },
  { title: "ログ設計", pre: 0.5 },
  { title: "テスト観点の整理", pre: 1.0, requiredSkills: ["テスト"] },
  { title: "詳細設計レビュー", pre: 1.0 },
  { title: "移行設計", pre: 1.0 },
  { title: "運用設計", pre: 1.0 },
  { title: "帳票の詳細設計", pre: 1.0 },
]) await addTask(g3, { ...t, createdOffset: -9 });

// 製造・単体テスト (frame 12) — all in the pool.
for (const t of [
  { title: "認証機能の実装", pre: 1.0, volume: "large" as Vol, difficulty: "high" as Dif, requiredSkills: ["API"] },
  { title: "商品一覧・検索の実装", pre: 1.0, volume: "large" as Vol, requiredSkills: ["React"] },
  { title: "カート・決済の実装", pre: 1.0, volume: "large" as Vol, difficulty: "high" as Dif },
  { title: "管理画面の実装", pre: 1.0, volume: "large" as Vol },
  { title: "バッチ処理の実装", pre: 1.0 },
  { title: "単体テスト実施", pre: 1.0 },
  { title: "コードレビュー対応", pre: 0.5 },
  { title: "結合テスト準備", pre: 1.0 },
]) await addTask(g4, { ...t, createdOffset: -9 });

// Project pool (not in any pack).
await addTask(null, { title: "開発環境の追加構築", pre: 0.5, createdOffset: -24 });
await addTask(null, { title: "週次報告資料の作成", pre: 0.5, createdOffset: -24 });

/* ---------- uncertain work (budget-based, LOE) ---------- */
await db.insert(schema.uncertainWorks).values({
  projectId: pid,
  groupId: g3,
  title: "決済代行サービスの仕様調査",
  budget: 3,
  consumed: 0,
  assigneeId: suzuki,
  status: "active",
  createdAt: created(-9),
});

/* ---------- this week's assignments (the days after the reference day) ---------- */
// Fill the rest of the current week by pulling existing pool tasks for
// every member. All of them stay unfinished and are planned after the
// reference day, so BAC (same tasks), PV (planned dates are in the
// future), EV and AC do not move, and — with no re-estimates set — the
// trend alerts stay exactly as arranged above.
async function assign(title: string, assigneeId: number, plannedOffset: number) {
  const rows = await db
    .update(schema.tasks)
    .set({ status: "assigned", assigneeId, plannedDate: day(plannedOffset) })
    .where(and(eq(schema.tasks.projectId, pid), eq(schema.tasks.title, title)))
    .returning({ id: schema.tasks.id });
  if (rows.length !== 1) {
    throw new Error(`assign: expected 1 task titled "${title}", got ${rows.length}`);
  }
}
// 鈴木 葵 — 基本設計をこのまま進める
await assign("API設計", suzuki, 1);
await assign("外部連携方式の検討", suzuki, 2);
await assign("非機能要件の整理", suzuki, 2);
// 高橋 蓮 — 詳細設計を先行して進める
await assign("詳細設計（バッチ処理）", takahashi, 1);
await assign("テスト観点の整理", takahashi, 2);
// 田中 美咲 — 詳細設計を先行して進める
await assign("エラー設計・例外方針", tanaka, 1);
await assign("ログ設計", tanaka, 1);
await assign("移行設計", tanaka, 2);
// 佐藤 健 — リーダーも自分のバケットを持つ
await assign("週次報告資料の作成", sato, 1);

// 田中 美咲 on the day after next can only work half a day (capacity 0.5),
// but 1.0 bucket of work is already pulled into it — the week view shows
// this day over capacity (red).
await db.insert(schema.dayBuckets).values({
  memberId: tanaka,
  date: day(2),
  capacity: 0.5,
});

/* ---------- frame change / rework / pending approval (demo signals) ---------- */
// 基本設計's frame grew 7 -> 8 because the deliverable grew (scope),
// recorded with its reason kind so history separates it from overrun.
await db.insert(schema.packFrameChanges).values({
  groupId: g2,
  oldFrame: 7,
  newFrame: 8,
  changedById: sato,
  reasonKind: "scope",
  comment: "管理画面の設計がスコープに追加されたため",
  createdAt: created(-9),
});
// One bounce: 画面設計 came back from review. Excluded from EVM, shown
// in the rework rate.
await db.insert(schema.reworkRecords).values({
  taskId: screenDesignTaskId,
  projectId: pid,
  groupId: g2,
  reason: "レビュー指摘で導線を修正",
  actual: 0.5,
  date: day(-1),
  memberId: suzuki,
  createdAt: created(-1),
});
// A request pending for 5 days, so the approval-stagnation badge and
// alert have something to show.
const [pendingReq] = await db
  .insert(schema.approvalRequests)
  .values({
    kind: "task",
    projectId: pid,
    groupId: g3,
    title: "アクセシビリティ観点の追加確認",
    requiredSkills: JSON.stringify(["テスト"]),
    volume: "medium",
    difficulty: "medium",
    buckets: 0.5,
    requestedById: tanaka,
    status: "pending",
    createdAt: created(-5),
  })
  .returning({ id: schema.approvalRequests.id });
await db.insert(schema.approvalRounds).values({
  requestId: pendingReq!.id,
  round: 1,
  comment: "受入条件にアクセシビリティ確認を含めたいです",
  submittedById: tanaka,
  submittedAt: created(-5),
});

console.log("サンプルデータを投入しました:");
console.log("  プロジェクト: ECサイト リニューアル");
console.log("  パック: 要件定義 → 基本設計 → 詳細設計 → 製造・単体テスト（先行関係・分類つき）");
console.log("  メンバー: リーダー1名 + メンバー3名 / タスク: 36件（完了10・進行中11・プール15）");
console.log("  今週の割当: 基準日の翌日・翌々日に各メンバーへ割当済み（うち1名・1日は容量超過）");
console.log("  不確実作業: 1件（予算3バケット）");
console.log("  枠変更履歴（スコープ増）・手戻り1件・承認待ち5日の申請1件・スキルタグつき");
console.log("  ログイン: 全員パスワード demo でログインできます（例: 佐藤 健 / demo）");
console.log("サーバーを起動すると、そのままの状態で各画面を確認できます: bun run start");
