// Demo data seeder for BucketProjManager.
//
// Inserts a complete sample project ("ECサイト リニューアル") so the app can
// be explored and screenshotted without entering data by hand: 4 packs in a
// finish-to-start chain (要件定義 → 基本設計 → 詳細設計 → 製造・単体テスト),
// 4 people, 36 tasks (done / in-progress / pool), and one uncertain work item.
// Estimates, re-estimates and actuals are arranged so the EVM numbers, the
// project progress line and the trend alerts all show something meaningful
// (SPI 0.82, CPI 0.90, one pack behind schedule, re-estimate trend alert).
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

async function member(name: string, role: "leader" | "member") {
  const [row] = await db
    .insert(schema.members)
    .values({ name, role, passwordHash: DEMO_PASSWORD_HASH, createdAt: BASE })
    .returning({ id: schema.members.id });
  return row!.id;
}
const sato = await member("佐藤 健", "leader");
const suzuki = await member("鈴木 葵", "member");
const takahashi = await member("高橋 蓮", "member");
const tanaka = await member("田中 美咲", "member");

/* ---------- packs (finish-to-start chain) ---------- */
async function pack(
  name: string,
  frame: number,
  dueOffset: number,
  predecessorId: number | null,
) {
  const [row] = await db
    .insert(schema.bucketGroups)
    .values({
      projectId: pid,
      name,
      frame,
      dueDate: day(dueOffset),
      predecessorId,
      createdAt: BASE,
    })
    .returning({ id: schema.bucketGroups.id });
  return row!.id;
}
const g1 = await pack("要件定義", 5, -8, null);
const g2 = await pack("基本設計", 8, 6, g1);
const g3 = await pack("詳細設計", 10, 13, g2);
const g4 = await pack("製造・単体テスト", 12, 20, g3);

/* ---------- tasks ---------- */
type Vol = "small" | "medium" | "large";
type Dif = "low" | "medium" | "high";
interface TaskSpec {
  title: string;
  pre: number;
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
  await db.insert(schema.tasks).values({
    projectId: pid,
    groupId,
    title: spec.title,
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
  });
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
for (const t of [
  done("画面設計（トップ・一覧）", 1.0, suzuki, -4, 1.5, 1.0, -4, { createdOffset: -9 }),
  done("画面設計（詳細・カート）", 1.0, takahashi, -3, 1.5, 1.5, -2, { createdOffset: -9 }),
]) await addTask(g2, t);
await addTask(g2, {
  title: "DB設計（ER図・テーブル定義）",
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
  { title: "API設計", pre: 1.0, difficulty: "high" as Dif },
  { title: "外部連携方式の検討", pre: 0.5 },
  { title: "セキュリティ設計", pre: 1.0, difficulty: "high" as Dif },
  { title: "性能・方式設計", pre: 1.0, difficulty: "high" as Dif },
  { title: "基本設計書レビュー", pre: 1.0 },
  { title: "非機能要件の整理", pre: 0.5 },
]) await addTask(g2, { ...t, createdOffset: -9 });

// 詳細設計 (frame 10) — 2 done ahead of its planned window, 1 in progress, rest pool.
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
  { title: "テスト観点の整理", pre: 1.0 },
  { title: "詳細設計レビュー", pre: 1.0 },
  { title: "移行設計", pre: 1.0 },
  { title: "運用設計", pre: 1.0 },
  { title: "帳票の詳細設計", pre: 1.0 },
]) await addTask(g3, { ...t, createdOffset: -9 });

// 製造・単体テスト (frame 12) — all in the pool.
for (const t of [
  { title: "認証機能の実装", pre: 1.0, volume: "large" as Vol, difficulty: "high" as Dif },
  { title: "商品一覧・検索の実装", pre: 1.0, volume: "large" as Vol },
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

console.log("サンプルデータを投入しました:");
console.log("  プロジェクト: ECサイト リニューアル");
console.log("  パック: 要件定義 → 基本設計 → 詳細設計 → 製造・単体テスト（先行関係つき）");
console.log("  メンバー: リーダー1名 + メンバー3名 / タスク: 36件（完了10・進行中2・プール24）");
console.log("  不確実作業: 1件（予算3バケット）");
console.log("  ログイン: 全員パスワード demo でログインできます（例: 佐藤 健 / demo）");
console.log("サーバーを起動すると、そのままの状態で各画面を確認できます: bun run start");
