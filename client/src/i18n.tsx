// Minimal dictionary-based i18n (Japanese / English) for the client UI.
//
// - `LangProvider` holds the selected language in React state, mirrors it
//   into a module-level variable (so plain functions in lib.ts can read
//   it) and persists it to localStorage. Default is Japanese.
// - `t(key, params)` looks the key up in the dictionary for the current
//   language and substitutes `{name}`-style placeholders.
// - The server also localizes its error messages: api.ts sends the
//   stored language with every request (see readStoredLang).

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type Lang = "ja" | "en";

const STORAGE_KEY = "bpm-lang";

export function readStoredLang(): Lang {
  try {
    return localStorage.getItem(STORAGE_KEY) === "en" ? "en" : "ja";
  } catch {
    return "ja";
  }
}

let currentLang: Lang = readStoredLang();

export function getLang(): Lang {
  return currentLang;
}

export const WEEKDAY_NAMES: Record<Lang, string[]> = {
  ja: ["日", "月", "火", "水", "木", "金", "土"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};

export const MONTH_NAMES_EN = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/* ---------------- common ---------------- */

const commonJa = {
  "common.leader": "リーダー",
  "common.member": "メンバー",
  "common.save": "保存",
  "common.close": "閉じる",
  "common.delete": "削除",
  "common.add": "追加",
  "common.cancel": "キャンセル",
  "common.edit": "編集",
  "common.create": "作成",
  "common.pool": "プール",
  "common.none": "なし",
  "common.quoted": "「{text}」",
  "common.assignee": "　担当 {name}",
  "common.priority": "優先 {n}",
  "common.budgetConsumed": "予算 {budget} ／ 消費 {consumed}",
  "common.consumedAria": "「{title}」の消費バケット",
  "common.refDate": "基準日（指定日）",
  "common.refDateAria": "基準日",
  "common.backToToday": "今日に戻す",
  "common.dueDate": "期日",
  "common.titleLabel": "タイトル",
  "common.nameLabel": "名前",
  "common.roleLabel": "役割",
  "common.kindLabel": "種別",
  "common.projectLabel": "プロジェクト",
  "common.initialEstimate": "事前見積もり",
  "common.budgetMax": "予算（上限3）",
  "common.predNoneStart": "なし（いつでも開始可）",
  "common.predNoneReady": "なし（いつでも着手可）",
  "common.noPacks": "パックがまだありません。",
  "common.enterTitle": "タイトルを入力してください",
  "common.acceptanceCriteria": "受入条件（任意）",
  "common.acceptanceCriteriaAria": "受入条件",
  "common.acceptanceCriteriaPh": "この成果物が完了と言える条件。例：レビュー承認済みで、受入テストが全件合格している",
  "common.acceptanceCriteriaLine": "受入条件：{text}",
  "common.completionCriteria": "完了条件（任意）",
  "common.completionCriteriaAria": "完了条件",
  "common.completionCriteriaPh": "このタスクが完了と言える条件。例：単体テストが通り、レビュー指摘が解消している",
  "common.completionCriteriaLine": "完了条件：{text}",
  "common.waitingBadge": "{who}待ち {days}日",
  "common.waitingFor": "待ち相手",
  "common.waitingForPh": "例：レビュー／顧客／他チーム",
  "common.waitingSince": "待ち開始日",
  "common.markWaiting": "待ちにする",
  "common.clearWaiting": "待ち解除",
  "common.interruptionBadge": "割り込み",
  "common.poolAge": "滞留 {days}日",
  "common.packSlack": "期日の余裕 {days}日",
  "common.interruptionRate": "{month} 割り込み率 {pct}%（割り込み {inter} ／ 総実績 {total}）",
  "common.interruptionRateNone": "{month} 割り込み率 —（実績なし）",
  "common.skillsLabel": "保有スキル（任意・カンマ区切り）",
  "common.skillsPh": "例：React, SQL, 設計",
  "common.requiredSkills": "必要スキル（任意・カンマ区切り）",
  "common.skillTags": "スキル：{tags}",
  "common.skillMatchFull": "スキル一致",
  "common.skillMatchPartial": "スキル一部一致（不足：{missing}）",
  "common.reworkRate": "手戻り率 {pct}%（手戻り {rework} ／ 総実績 {total}・{n}件）",
  "common.reworkRateNone": "手戻り率 —（実績なし）",
  "common.approvalWaiting": "承認待ち {days}日",
  "common.forecastLine": "着地見込み {date}（期日との差 {diff}日）",
  "common.forecastNoDue": "着地見込み {date}（期日なし）",
  "common.forecastBasis":
    "根拠：残り {remaining}（未完了タスク {task}＋未分解の枠 {unbroken}）÷ チーム容量 約{daily}/日（{members}人・例外日と非勤務日を考慮）≒ {days}営業日。全員の容量をこのパックに充てる前提です",
  "common.forecastDone": "残り作業なし（着地済み）",
  "common.forecastNoCapacity": "着地見込みは計算できません（メンバー未登録、または容量がありません）",
  "common.reworkSection": "手戻りを記録",
  "common.reworkNote":
    "完了後に戻ってきた作業を、元タスクに紐付けて理由と実績だけ記録します。EVMには入れず、手戻り率で見ます。",
  "common.reworkTask": "元の完了タスク",
  "common.reworkReason": "戻ってきた理由",
  "common.reworkReasonPh": "例：レビュー指摘で修正",
  "common.reworkActual": "手戻り実績（バケット）",
  "common.reworkRecord": "手戻りとして記録",
  "common.reworkRecorded": "手戻りを記録しました",
  "common.reworkNone": "記録できる完了タスクがありません。",
  "common.reworkLine": "手戻り {actual}（{date}）：{reason}",
} as const;

const commonEn: Record<keyof typeof commonJa, string> = {
  "common.leader": "Leader",
  "common.member": "Member",
  "common.save": "Save",
  "common.close": "Close",
  "common.delete": "Delete",
  "common.add": "Add",
  "common.cancel": "Cancel",
  "common.edit": "Edit",
  "common.create": "Create",
  "common.pool": "Pool",
  "common.none": "None",
  "common.quoted": "\"{text}\"",
  "common.assignee": " Assignee: {name}",
  "common.priority": "Priority {n}",
  "common.budgetConsumed": "Budget {budget} / Consumed {consumed}",
  "common.consumedAria": "Consumed buckets for \"{title}\"",
  "common.refDate": "Reference date",
  "common.refDateAria": "Reference date",
  "common.backToToday": "Back to today",
  "common.dueDate": "Due date",
  "common.titleLabel": "Title",
  "common.nameLabel": "Name",
  "common.roleLabel": "Role",
  "common.kindLabel": "Kind",
  "common.projectLabel": "Project",
  "common.initialEstimate": "Initial estimate",
  "common.budgetMax": "Budget (max 3)",
  "common.predNoneStart": "None (can start anytime)",
  "common.predNoneReady": "None (can start anytime)",
  "common.noPacks": "No packs yet.",
  "common.enterTitle": "Please enter a title",
  "common.acceptanceCriteria": "Acceptance criteria (optional)",
  "common.acceptanceCriteriaAria": "Acceptance criteria",
  "common.acceptanceCriteriaPh": "What must hold for this deliverable to count as done. E.g. review approved and all acceptance tests pass",
  "common.acceptanceCriteriaLine": "Acceptance criteria: {text}",
  "common.completionCriteria": "Completion criteria (optional)",
  "common.completionCriteriaAria": "Completion criteria",
  "common.completionCriteriaPh": "What must hold for this task to count as done. E.g. unit tests pass and review comments are resolved",
  "common.completionCriteriaLine": "Completion criteria: {text}",
  "common.waitingBadge": "Waiting on {who} · {days}d",
  "common.waitingFor": "Waiting on",
  "common.waitingForPh": "e.g. review / customer / other team",
  "common.waitingSince": "Waiting since",
  "common.markWaiting": "Mark waiting",
  "common.clearWaiting": "Clear wait",
  "common.interruptionBadge": "Interruption",
  "common.poolAge": "In pool {days}d",
  "common.packSlack": "Slack {days}d",
  "common.interruptionRate": "{month} interruption rate {pct}% (interruption {inter} / total {total})",
  "common.interruptionRateNone": "{month} interruption rate — (no actuals)",
  "common.skillsLabel": "Held skills (optional, comma-separated)",
  "common.skillsPh": "e.g. React, SQL, design",
  "common.requiredSkills": "Required skills (optional, comma-separated)",
  "common.skillTags": "Skills: {tags}",
  "common.skillMatchFull": "Skill match",
  "common.skillMatchPartial": "Partial skill match (missing: {missing})",
  "common.reworkRate": "Rework rate {pct}% (rework {rework} / total {total}, {n} records)",
  "common.reworkRateNone": "Rework rate — (no actuals)",
  "common.approvalWaiting": "Awaiting approval {days}d",
  "common.forecastLine": "Forecast landing {date} ({diff}d vs due date)",
  "common.forecastNoDue": "Forecast landing {date} (no due date)",
  "common.forecastBasis":
    "Basis: remaining {remaining} (unfinished tasks {task} + unbroken frame {unbroken}) / team capacity ~{daily}/day ({members} people, exception days and non-working days considered) ≈ {days} working days. Assumes the whole team's capacity goes to this pack",
  "common.forecastDone": "No work remaining (landed)",
  "common.forecastNoCapacity": "Cannot forecast landing (no members, or no capacity)",
  "common.reworkSection": "Record rework",
  "common.reworkNote":
    "Work that came back after completion, recorded against the original task with just the reason and actuals. Excluded from EVM; tracked via the rework rate.",
  "common.reworkTask": "Original completed task",
  "common.reworkReason": "Why it came back",
  "common.reworkReasonPh": "e.g. fix from review comments",
  "common.reworkActual": "Rework actual (buckets)",
  "common.reworkRecord": "Record as rework",
  "common.reworkRecorded": "Rework recorded",
  "common.reworkNone": "No completed task to record against.",
  "common.reworkLine": "Rework {actual} ({date}): {reason}",
};

/* ---------------- app shell ---------------- */

const appJa = {
  "app.title": "バケット式プロジェクト管理",
  "app.langGroup": "言語",
  "app.setupTitle": "はじめに",
  "app.setupIntro":
    "1日＝1バケット（6時間）で仕事を管理します。まずプロジェクトと人を登録してください。リーダーが成果物ごとに「パック」と枠を作り、メンバーがプールからタスクを自分のバケットへ引く運用です。",
  "app.projectName": "プロジェクト名",
  "app.memberName": "メンバー名",
  "app.createProject": "プロジェクトを作成",
  "app.addPerson": "人を追加",
  "app.loading": "読み込み中…",
  "app.loadFailed": "読み込みに失敗しました：{msg}",
  "app.unknownError": "不明なエラー",
  "app.addProject": "＋プロジェクト",
  "app.newProjectName": "新しいプロジェクト名",
  "app.deleteSelectedProject": "選択中のプロジェクトを削除",
  "app.tabPacks": "パック管理",
  "app.tabApprovals": "承認",
  "app.tabApprovalsCount": "承認（{n}）",
  "app.tabLightning": "稲妻線",
  "app.tabWeek": "週ビュー",
  "app.tabProject": "プロジェクト",
  "app.tabMembers": "メンバー",
  "app.tabCalendar": "カレンダー",
  "app.navLeader": "リーダー画面",
  "app.navMember": "メンバー画面",
  "app.tabMyBucket": "マイバケット",
  "app.tabProjectStatus": "プロジェクト状況",
} as const;

const appEn: Record<keyof typeof appJa, string> = {
  "app.title": "Bucket Project Manager",
  "app.langGroup": "Language",
  "app.setupTitle": "Getting started",
  "app.setupIntro":
    "Work is managed in buckets: 1 day = 1 bucket (6 hours). First, register a project and people. Leaders create a \"pack\" and a frame for each deliverable, and members pull tasks from the pool into their own buckets.",
  "app.projectName": "Project name",
  "app.memberName": "Member name",
  "app.createProject": "Create project",
  "app.addPerson": "Add person",
  "app.loading": "Loading…",
  "app.loadFailed": "Failed to load: {msg}",
  "app.unknownError": "Unknown error",
  "app.addProject": "+ Project",
  "app.newProjectName": "New project name",
  "app.deleteSelectedProject": "Delete selected project",
  "app.tabPacks": "Packs",
  "app.tabApprovals": "Approvals",
  "app.tabApprovalsCount": "Approvals ({n})",
  "app.tabLightning": "Progress Line",
  "app.tabWeek": "Week",
  "app.tabProject": "Project",
  "app.tabMembers": "Members",
  "app.tabCalendar": "Calendar",
  "app.navLeader": "Leader screens",
  "app.navMember": "Member screens",
  "app.tabMyBucket": "My Bucket",
  "app.tabProjectStatus": "Project Status",
};

/* ---------------- auth (login / passwords) ---------------- */

const authJa = {
  "auth.loginTitle": "ログイン",
  "auth.loginIntro": "メンバーを選んでパスワードを入力してください。",
  "auth.memberLabel": "メンバー",
  "auth.passwordLabel": "パスワード",
  "auth.loginButton": "ログイン",
  "auth.logoutButton": "ログアウト",
  "auth.changePasswordButton": "パスワード変更",
  "auth.currentPasswordLabel": "現在のパスワード",
  "auth.newPasswordLabel": "新しいパスワード",
  "auth.confirmPasswordLabel": "新しいパスワード（確認）",
  "auth.passwordMismatch": "新しいパスワードと確認用パスワードが一致しません。",
  "auth.passwordTooShort": "パスワードは6文字以上で入力してください。",
  "auth.passwordChanged": "パスワードを変更しました。",
  "auth.currentUser": "{name}（{role}）",
  "auth.noPasswordNote":
    "このメンバーにはパスワードが設定されていません。リーダーにパスワードを設定してもらってください。",
  "auth.noMembers": "メンバーが登録されていません。",
  "auth.passwordSet": "パスワード設定済み",
  "auth.passwordNotSet": "パスワード未設定",
  "auth.newPasswordPlaceholder": "新しいパスワード（6文字以上）",
  "auth.setPasswordButton": "パスワードを設定",
  "auth.passwordSaved": "パスワードを設定しました。",
  "auth.setupModeNote":
    "初期設定モード：まだ誰にもパスワードが設定されていないため、ログインなしで表示しています。メンバー管理画面でリーダーのパスワードを設定すると、次回からログインが必要になります。",
} as const;

const authEn: Record<keyof typeof authJa, string> = {
  "auth.loginTitle": "Log in",
  "auth.loginIntro": "Choose your name and enter your password.",
  "auth.memberLabel": "Member",
  "auth.passwordLabel": "Password",
  "auth.loginButton": "Log in",
  "auth.logoutButton": "Log out",
  "auth.changePasswordButton": "Change password",
  "auth.currentPasswordLabel": "Current password",
  "auth.newPasswordLabel": "New password",
  "auth.confirmPasswordLabel": "New password (confirmation)",
  "auth.passwordMismatch": "The new password and its confirmation do not match.",
  "auth.passwordTooShort": "Password must be at least 6 characters.",
  "auth.passwordChanged": "Your password has been changed.",
  "auth.currentUser": "{name} ({role})",
  "auth.noPasswordNote":
    "No password has been set for this member yet. Ask a leader to set one in Member Management.",
  "auth.noMembers": "No members are registered yet.",
  "auth.passwordSet": "Password set",
  "auth.passwordNotSet": "No password set",
  "auth.newPasswordPlaceholder": "New password (at least 6 characters)",
  "auth.setPasswordButton": "Set password",
  "auth.passwordSaved": "Password saved.",
  "auth.setupModeNote":
    "Setup mode: no one has a password yet, so you are in without logging in. Once a leader's password is set in Member Management, login will be required from then on.",
};

/* ---------------- shared UI (ui.tsx) ---------------- */

const uiJa = {
  "ui.unset": "未設定",
  "ui.volume": "ボリューム",
  "ui.difficulty": "難易度",
  "ui.metaVolDiff": "量{vol}・難{diff}",
  "ui.metaInitial": "事前 {v}",
  "ui.colon": "：",
  "ui.dotSep": "・",
  "ui.metaRe": "　再 {v}",
  "ui.metaActual": "　実績 {v}",
  "ui.metaSep": "　",
  "ui.metaFollowUp": "　（継続タスク）",
  "ui.readyBadge": "着手可（先行「{title}」完了）",
  "ui.waitingBadge": "先行待ち（{title}）",
  "ui.historyNone": "履歴・コメントの記録はありません（記録開始前の申請）。",
  "ui.historyRequestedBy": "申請者 {name}・{dt}",
  "ui.roundSubmit": "ラウンド{n} 申請",
  "ui.submit": "申請",
  "ui.noSubmitComment": "（申請コメントなし）",
  "ui.decisionApproved": "承認",
  "ui.decisionRejected": "否決",
  "ui.noDecisionComment": "（決裁コメントなし）",
  "ui.awaitingDecision": "決裁待ち",
  "ui.alertsTitle": "アラート（傾向）",
  "ui.evmBac": "BAC（事前見積もり合計）",
  "ui.evmPv": "PV（計画）",
  "ui.evmEv": "EV（出来高）",
  "ui.evmAc": "AC（実績）",
  "ui.evmSpi": "SPI（EV/PV）",
  "ui.evmCpi": "CPI（EV/AC）",
  "ui.spiBehind": "遅れ気味",
  "ui.cpiOver": "見積もり超過気味",
  "ui.evmNote":
    "単位はバケット。EVは0/100ルール（完了で100%、未完了は0）。タスク {total} 件中 {done} 件完了。",
  "ui.evmLoeNote":
    "不確実作業（LOE）はEVMに含めず、予算 {budget} に対して消費 {consumed} を別管理。",
  "ui.ganttHint": "基準線より左に膨らむ行＝遅延、右に出る行＝先行",
  "ui.ganttSep": " ・ ",
  "ui.ganttRefLabel": "基準日 {date}",
  "ui.ganttLegend1":
    "帯＝計画期間、帯の中の色＝基準日時点の進捗。進捗点を結んだ折れ線が稲妻線です。凡例：",
  "ui.ganttLegendBehind": "●遅延",
  "ui.ganttLegendLeft": "（基準線より左）",
  "ui.ganttLegendAhead": "●先行・完了",
  "ui.ganttLegendRight": "（基準線より右）",
  "ui.ganttLegendOnTrack": "●予定どおり",
  "ui.ganttLegendFuture": "●未開始",
  "ui.ganttLegendTail": "。灰色の列は非勤務日（土日・祝日・休日）です。",
  "ui.accEmpty": "完了したタスクがまだありません。",
  "ui.accSummary": "実績 ÷ 再見積もり（1.00が一致）。直近{n}件の平均 {avg}",
  "ui.accTooltipName": "実績/再見積もり",
  "ui.accTimes": "{v}倍",
  "ui.accHide": "内訳を閉じる",
  "ui.accShow": "タスク別の内訳を見る",
} as const;

const uiEn: Record<keyof typeof uiJa, string> = {
  "ui.unset": "Not set",
  "ui.volume": "Volume",
  "ui.difficulty": "Difficulty",
  "ui.metaVolDiff": "Vol {vol} · Diff {diff}",
  "ui.metaInitial": "Initial {v}",
  "ui.colon": ": ",
  "ui.dotSep": " · ",
  "ui.metaRe": " · Re-est. {v}",
  "ui.metaActual": " · Actual {v}",
  "ui.metaSep": " · ",
  "ui.metaFollowUp": " · (follow-up)",
  "ui.readyBadge": "Ready (predecessor \"{title}\" done)",
  "ui.waitingBadge": "Waiting on predecessor ({title})",
  "ui.historyNone": "No recorded history or comments (this request predates history recording).",
  "ui.historyRequestedBy": "Requested by {name} · {dt}",
  "ui.roundSubmit": "Round {n} — submitted",
  "ui.submit": "Submitted",
  "ui.noSubmitComment": "(no submission comment)",
  "ui.decisionApproved": "Approved",
  "ui.decisionRejected": "Rejected",
  "ui.noDecisionComment": "(no decision comment)",
  "ui.awaitingDecision": "Awaiting decision",
  "ui.alertsTitle": "Alerts (trends)",
  "ui.evmBac": "BAC (sum of initial estimates)",
  "ui.evmPv": "PV (planned)",
  "ui.evmEv": "EV (earned)",
  "ui.evmAc": "AC (actual)",
  "ui.evmSpi": "SPI (EV/PV)",
  "ui.evmCpi": "CPI (EV/AC)",
  "ui.spiBehind": "Behind schedule",
  "ui.cpiOver": "Over estimate",
  "ui.evmNote":
    "All values in buckets. EV uses the 0/100 rule (100% when done, 0 otherwise). {done} of {total} tasks done.",
  "ui.evmLoeNote":
    " Uncertain work (LOE) is excluded from EVM and tracked separately: {consumed} consumed against a budget of {budget}.",
  "ui.ganttHint": "Rows bulging left of the reference line are behind; rows sticking out to the right are ahead",
  "ui.ganttSep": " · ",
  "ui.ganttRefLabel": "Ref {date}",
  "ui.ganttLegend1":
    "Bar = planned period; the fill = progress as of the reference date. The zigzag joining the progress points is the progress line. Legend:",
  "ui.ganttLegendBehind": "● Behind",
  "ui.ganttLegendLeft": " (left of the line)",
  "ui.ganttLegendAhead": "● Ahead / Done",
  "ui.ganttLegendRight": " (right of the line)",
  "ui.ganttLegendOnTrack": "● On track",
  "ui.ganttLegendFuture": "● Not started",
  "ui.ganttLegendTail": ". Gray columns are non-working days (weekends, holidays, days off).",
  "ui.accEmpty": "No completed tasks yet.",
  "ui.accSummary": "Actual ÷ re-estimate (1.00 = exact match). Average over the most recent {n}: {avg}",
  "ui.accTooltipName": "Actual / Re-estimate",
  "ui.accTimes": "{v}x",
  "ui.accHide": "Hide breakdown",
  "ui.accShow": "Show per-task breakdown",
};

/* ---------------- derived text (lib.ts) ---------------- */

const libJa = {
  "lib.alertFrame": "パック「{name}」の中身の合計 {sum} が枠 {frame} を超えています",
  "lib.alertRe":
    "再見積もりが事前見積もりを上回る傾向が続いています（直近{n}件の平均 {avg}倍）",
  "lib.alertCpi": "CPIが悪化傾向です（前回 {prev} → 直近 {recent}）",
  "lib.alertWaiting": "「{title}」は{who}待ちで{days}日経過しています（3日超）",
  "lib.subPlanned": "計画 {date}",
  "lib.subUnassigned": "未割当",
  "lib.subDone": "完了 {date}",
  "lib.subClosed": "未完了クローズ",
  "lib.subPredecessor": "先行 {title}",
  "lib.subInitial": "事前 {v}",
  "lib.packSub": "EV {ev}／枠 {frame} ・ {pct}%",
  "lib.alertApproval": "「{title}」は承認待ちで{days}日経過しています（3日超）",
} as const;

const libEn: Record<keyof typeof libJa, string> = {
  "lib.alertFrame": "Contents of pack \"{name}\" total {sum}, exceeding the frame of {frame}",
  "lib.alertRe":
    "Re-estimates keep running above initial estimates (average {avg}x over the last {n})",
  "lib.alertCpi": "CPI is trending down ({prev} → {recent})",
  "lib.alertWaiting": "\"{title}\" has been waiting on {who} for {days} days (over 3)",
  "lib.subPlanned": "Planned {date}",
  "lib.subUnassigned": "Unassigned",
  "lib.subDone": "Done {date}",
  "lib.subClosed": "Closed (incomplete)",
  "lib.subPredecessor": "Predecessor: {title}",
  "lib.subInitial": "Initial {v}",
  "lib.packSub": "EV {ev} / Frame {frame} · {pct}%",
  "lib.alertApproval": "\"{title}\" has been awaiting approval for {days} days (over 3)",
};

/* ---------------- leader views ---------------- */

const leaderJa = {
  "leader.taskName": "タスク名",
  "leader.initialEstBuckets": "事前見積もり（バケット）",
  "leader.priorityHint": "優先順位（小さいほど先）",
  "leader.priority": "優先順位",
  "leader.belongsTo": "所属（パック／プール）",
  "leader.belongsToAria": "所属",
  "leader.predTaskAria": "先行タスク",
  "leader.predTask": "先行タスク（同じパック内・任意）",
  "leader.enterTaskName": "タスク名を入力してください",
  "leader.addTask": "＋ タスクを追加",
  "leader.taskNameSplit": "タスク名（最大1バケットに分割）",
  "leader.frameLine": "枠 {frame} ／ 中身の事前見積もり合計 {sum}",
  "leader.dueLine": "期日 {date}",
  "leader.doneLine": "完了 {done}/{total}",
  "leader.predLine": "先行：{name}",
  "leader.badgeDone": "完了",
  "leader.badgeCanStart": "開始可能",
  "leader.badgeWaiting": "先行待ち（{name}）",
  "leader.editPack": "パックを編集",
  "leader.overSignal": "枠超過のシグナル：合計 {sum} が枠 {frame} を {over} 上回っています",
  "leader.frameHistory": "枠の変更履歴（{n}件）",
  "leader.frameHistoryNone":
    "変更履歴はありません。現在の枠 {frame} が初期値です（EVMのベースラインは動いていません）。",
  "leader.frameChangeItem": "枠 {old} → {new}",
  "leader.changedBy": "変更者 {name}",
  "leader.deliverableName": "成果物名",
  "leader.frameTotal": "枠（総バケット数）",
  "leader.frameRough": "枠（総バケット数の当たり）",
  "leader.predPackEdit": "先行パック（完了したら開始できる）",
  "leader.predPackAria": "先行パック",
  "leader.frameReasonAria": "枠の変更理由",
  "leader.changerAria": "変更者",
  "leader.frameReason": "枠の変更コメント（枠を変える場合は必須）",
  "leader.frameReasonPh": "例：中身の合計が枠を超えたため",
  "leader.changer": "変更者（枠の変更履歴用）",
  "leader.deletePack": "パックを削除（タスクはプールへ）",
  "leader.packEmpty":
    "まだ中身がありません。パックの開始直前に、リーダーとメンバーでタスクへ落とし込みます。",
  "leader.budgetReached": "予算到達：卒業／延長／やめる を決めてください",
  "leader.consumed": "消費",
  "leader.packsSection": "パック（成果物）",
  "leader.duePacksOnly": "期日（パックにだけ付く）",
  "leader.predPack": "先行パック（任意）",
  "leader.enterDeliverable": "成果物名を入力してください",
  "leader.createPack": "パックを作成",
  "leader.category": "分類",
  "leader.categoryLabel": "分類（任意）",
  "leader.categoryPh": "例：詳細設計書",
  "leader.uncategorized": "未分類",
  "leader.categorySummary": "{count}件（完了 {done}・進行中 {active}・遅延 {behind}）",
  "leader.categoryFrameProgress": "枠合計 {frame}・進捗 {pct}%（EV {ev}／BAC {bac}）",
  "leader.evmByCategory": "分類別EVM",
  "leader.noPacksYet":
    "パックがまだありません。まず成果物と枠だけ作り、中身は開始直前に落とし込みます。",
  "leader.poolSection": "プール（パック未割当のタスク）",
  "leader.poolEmpty": "プールは空です。",
  "leader.uncertainSection": "不確実作業（予算制・LOE）",
  "leader.uncertainNote":
    "見積もりではなく予算で管理します（上限3バケット）。EVMの進捗には含めず、予算消費だけを追います。予算を使い切ったら自動では延長せず、卒業（通常タスクへ変換）／延長（予算追加・履歴に残る）／やめる のどれにするか決めます。",
  "leader.uncertainNone": "不確実作業はありません。",
  "leader.uncertainTitle": "件名（調査など）",
  "leader.uncertainTitleAria": "不確実作業の件名",
  "leader.packOptional": "所属パック（任意）",
  "leader.packAria": "所属パック",
  "leader.deciderAria": "決裁者",
  "leader.enterUncertainTitle": "件名を入力してください",
  "leader.addUncertain": "不確実作業を追加",
  "leader.kindTaskAdd": "タスク追加",
  "leader.kindUncertainAdd": "不確実作業の追加",
  "leader.metaPack": "パック「{name}」",
  "leader.metaInitial": "事前見積もり {v}",
  "leader.metaBudget": "予算 {v}",
  "leader.metaRequestedBy": "申請者 {name}",
  "leader.decisionComment": "決裁コメント（任意・否決時は理由を推奨）",
  "leader.decisionCommentAria": "「{title}」への決裁コメント",
  "leader.decisionCommentPh": "例：今の枠では収まらないため、来週のパックで再申請してください",
  "leader.approve": "承認する",
  "leader.reject": "否決する",
  "leader.pendingSection": "承認待ちの追加申請",
  "leader.decider": "決裁者（記録用）",
  "leader.approvalsNote":
    "申請・決裁のコメントと履歴は残り続け、消えません。否決された申請は申請者が修正して再申請できます。",
  "leader.noPending": "承認待ちはありません。",
  "leader.historySection": "処理済み（履歴）",
  "leader.lightningIntro":
    "パック単位の稲妻線です（ガント形式：縦軸＝タスク、横軸＝日付）。基準日時点の実績で進捗を取り、基準線より左に膨らむ行は遅延、右に出る行は先行です。プロジェクト全体の稲妻線は「プロジェクト」画面（メンバーは「プロジェクト状況」）にあります。",
  "leader.frameTotalLine": "枠 {frame}／合計 {sum}",
  "leader.dueFrag": "／期日 {date}",
  "leader.predFrag": "／先行 {name}",
  "leader.doneFrag": "／完了",
  "leader.waitingFrag": "／先行待ち（{name}）",
  "leader.packNoTasks": "このパックにはまだタスクがありません。タスクが落ちてくると行が並びます。",
  "leader.evmSection": "EVM（バケット単位）",
  "leader.lightningProject": "稲妻線（プロジェクト全体）",
  "leader.projectLightningNote":
    "行＝パック、帯＝計画期間（配置日〜期日。先行パックがある場合はその完了予定の翌勤務日から）。帯の中の色＝基準日時点のEV進捗（完了タスクの事前見積もり合計 ÷ 枠）。進捗点を結んだ折れ線が稲妻線で、基準線より左に膨らむパックは遅延、右に出るパックは先行です。パックの中身が落ちてきても計画の基準は枠のままです。",
  "leader.packProgress": "パックの進捗",
  "leader.dataSection": "データの書き出し・読み込み",
  "leader.dataExportNote":
    "全データを JSON ファイルとして書き出します（バックアップ用）。パスワードとセッションは含まれません。",
  "leader.dataExportButton": "書き出す",
  "leader.dataImportNote":
    "書き出した JSON ファイルを読み込むと、現在のデータはすべて置き換わります。パスワードは復元されないため、読み込み後にリーダーが再設定してください。",
  "leader.dataImportButton": "ファイルを選んで読み込む",
  "leader.dataImportConfirm":
    "現在のデータはすべて置き換わります。パスワードは復元されません。読み込みを実行しますか？",
  "leader.dataImportDone": "読み込みました。再度ログインしてください。",
  "leader.dataImportFailed": "読み込みに失敗しました：{msg}",
  "leader.packChain": "パックの鎖：",
  "leader.evFramePct": "EV {ev} ／ 枠 {frame}（{pct}%）",
  "leader.overdueFrag": "・超過",
  "leader.overFrame": "枠超過",
  "leader.membersSection": "メンバー登録",
  "leader.enterName": "名前を入力してください",
  "leader.accuracyTitle": "{name} の見積もり精度（推移）",
  "leader.accuracyNote":
    "精度は担当した作業の内訳とセットで見ます。難しい・量の多い作業を引き受けた人の数字は荒れやすく、それ自体は悪いことではありません。",
  "leader.breakdownTitle": "担当作業の内訳",
  "leader.byDifficulty": "難易度別",
  "leader.byVolume": "ボリューム別",
  "leader.breakdownDiffRow": "難易度{label}：{count}件／{buckets}バケット",
  "leader.breakdownVolRow": "ボリューム{label}：{count}件／{buckets}バケット",
  "leader.breakdownAvg": "／実績÷再見積もり平均 {avg}",
  "leader.taskHistory": "担当タスク履歴",
  "leader.noAssignedTasks": "担当タスクはまだありません。",
  "leader.weekTitle": "週ビュー",
  "leader.weekNote":
    "各メンバーのバケットは全プロジェクト共通です。数字は「詰めた量／容量」で、太字は使用あり、赤字は容量超過です。",
  "leader.weekPrev": "前週",
  "leader.weekNext": "翌週",
  "leader.weekDate": "対象日",
  "leader.weekMember": "メンバー",
  "leader.weekTotal": "合計",
  "leader.weekEmpty": "メンバーがまだいません。",
  "leader.frameReasonKind": "理由区分（枠を変える場合は必須）",
  "leader.frameReasonKindAria": "枠変更の理由区分",
  "leader.frameReasonSelect": "選択してください",
  "leader.frameChangeReason": "理由区分：{kind}",
  "leader.memberEdit": "メンバーを編集",
} as const;

const leaderEn: Record<keyof typeof leaderJa, string> = {
  "leader.taskName": "Task name",
  "leader.initialEstBuckets": "Initial estimate (buckets)",
  "leader.priorityHint": "Priority (lower comes first)",
  "leader.priority": "Priority",
  "leader.belongsTo": "Assignment (Pack / Pool)",
  "leader.belongsToAria": "Assignment",
  "leader.predTaskAria": "Predecessor task",
  "leader.predTask": "Predecessor task (same pack, optional)",
  "leader.enterTaskName": "Please enter a task name",
  "leader.addTask": "+ Add task",
  "leader.taskNameSplit": "Task name (split to at most 1 bucket)",
  "leader.frameLine": "Frame {frame} / Initial-estimate total of contents {sum}",
  "leader.dueLine": "Due {date}",
  "leader.doneLine": "Done {done}/{total}",
  "leader.predLine": "Predecessor: {name}",
  "leader.badgeDone": "Done",
  "leader.badgeCanStart": "Can start",
  "leader.badgeWaiting": "Waiting on {name}",
  "leader.editPack": "Edit pack",
  "leader.overSignal": "Over-frame signal: contents total {sum} exceeds the frame {frame} by {over}",
  "leader.frameHistory": "Frame change history ({n})",
  "leader.frameHistoryNone":
    "No changes recorded. The current frame {frame} is the initial value (the EVM baseline has not moved).",
  "leader.frameChangeItem": "Frame {old} → {new}",
  "leader.changedBy": "Changed by {name}",
  "leader.deliverableName": "Deliverable name",
  "leader.frameTotal": "Frame (total buckets)",
  "leader.frameRough": "Frame (rough total buckets)",
  "leader.predPackEdit": "Predecessor pack (can start when it completes)",
  "leader.predPackAria": "Predecessor pack",
  "leader.frameReasonAria": "Reason for frame change",
  "leader.changerAria": "Changed by",
  "leader.frameReason": "Frame-change comment (required when changing the frame)",
  "leader.frameReasonPh": "e.g. Contents total exceeded the frame",
  "leader.changer": "Changed by (for frame history)",
  "leader.deletePack": "Delete pack (tasks move to the pool)",
  "leader.packEmpty":
    "No contents yet. Just before the pack starts, leader and members break it down into tasks.",
  "leader.budgetReached": "Budget reached: choose graduate / extend / quit",
  "leader.consumed": "Consumed",
  "leader.packsSection": "Packs (Deliverables)",
  "leader.duePacksOnly": "Due date (set on packs only)",
  "leader.predPack": "Predecessor pack (optional)",
  "leader.enterDeliverable": "Please enter a deliverable name",
  "leader.createPack": "Create pack",
  "leader.category": "Category",
  "leader.categoryLabel": "Category (optional)",
  "leader.categoryPh": "e.g. Detailed design docs",
  "leader.uncategorized": "Uncategorized",
  "leader.categorySummary": "{count} packs (done {done} · in progress {active} · behind {behind})",
  "leader.categoryFrameProgress": "Frame total {frame} · Progress {pct}% (EV {ev} / BAC {bac})",
  "leader.evmByCategory": "EVM by category",
  "leader.noPacksYet":
    "No packs yet. Create just the deliverable and its frame first; break down the contents just before starting.",
  "leader.poolSection": "Pool (tasks not assigned to a pack)",
  "leader.poolEmpty": "The pool is empty.",
  "leader.uncertainSection": "Uncertain Work (budget-based, LOE)",
  "leader.uncertainNote":
    "Managed by budget rather than estimates (max 3 buckets). Excluded from EVM progress; only budget consumption is tracked. When the budget runs out it is never extended automatically — you choose to graduate (convert to a regular task), extend (add budget, recorded in history), or quit.",
  "leader.uncertainNone": "No uncertain work.",
  "leader.uncertainTitle": "Title (e.g. an investigation)",
  "leader.uncertainTitleAria": "Uncertain work title",
  "leader.packOptional": "Pack (optional)",
  "leader.packAria": "Pack",
  "leader.deciderAria": "Decider",
  "leader.enterUncertainTitle": "Please enter a title",
  "leader.addUncertain": "Add uncertain work",
  "leader.kindTaskAdd": "Task addition",
  "leader.kindUncertainAdd": "Uncertain work addition",
  "leader.metaPack": "Pack \"{name}\"",
  "leader.metaInitial": "Initial estimate {v}",
  "leader.metaBudget": "Budget {v}",
  "leader.metaRequestedBy": "Requested by {name}",
  "leader.decisionComment": "Decision comment (optional; please give a reason when rejecting)",
  "leader.decisionCommentAria": "Decision comment for \"{title}\"",
  "leader.decisionCommentPh": "e.g. It does not fit in the current frame — please resubmit it in next week's pack",
  "leader.approve": "Approve",
  "leader.reject": "Reject",
  "leader.pendingSection": "Pending addition requests",
  "leader.decider": "Decider (for the record)",
  "leader.approvalsNote":
    "Comments and history for requests and decisions are kept permanently. A rejected request can be edited and resubmitted by its requester.",
  "leader.noPending": "No requests are awaiting approval.",
  "leader.historySection": "Processed (history)",
  "leader.lightningIntro":
    "Progress lines per pack (Gantt form: tasks on the vertical axis, dates on the horizontal axis). Progress is measured as of the reference date; rows bulging left of the reference line are behind, rows sticking out to the right are ahead. The project-wide progress line is on the \"Project\" screen (\"Project Status\" for members).",
  "leader.frameTotalLine": "Frame {frame} / Total {sum}",
  "leader.dueFrag": " / Due {date}",
  "leader.predFrag": " / Predecessor {name}",
  "leader.doneFrag": " / Done",
  "leader.waitingFrag": " / Waiting on {name}",
  "leader.packNoTasks": "This pack has no tasks yet. Rows appear as tasks are broken down into it.",
  "leader.evmSection": "EVM (bucket units)",
  "leader.lightningProject": "Progress Line (whole project)",
  "leader.projectLightningNote":
    "Rows are packs; bars are planned periods (placement date to due date; with a predecessor pack, from the next working day after its planned completion). The fill is EV progress as of the reference date (sum of initial estimates of completed tasks ÷ frame). The zigzag joining the progress points is the progress line: packs bulging left of the reference line are behind, packs sticking out to the right are ahead. The plan baseline stays the frame even after the pack's contents are broken down.",
  "leader.packProgress": "Pack progress",
  "leader.dataSection": "Export & import data",
  "leader.dataExportNote":
    "Download all data as a JSON file (for backup). Passwords and sessions are not included.",
  "leader.dataExportButton": "Export",
  "leader.dataImportNote":
    "Importing an exported JSON file replaces all current data. Passwords are not restored, so a leader must set them again after the import.",
  "leader.dataImportButton": "Choose a file and import",
  "leader.dataImportConfirm":
    "All current data will be replaced. Passwords will not be restored. Do you want to run the import?",
  "leader.dataImportDone": "Import complete. Please log in again.",
  "leader.dataImportFailed": "Import failed: {msg}",
  "leader.packChain": "Pack chain:",
  "leader.evFramePct": "EV {ev} / Frame {frame} ({pct}%)",
  "leader.overdueFrag": " · Overdue",
  "leader.overFrame": "Over frame",
  "leader.membersSection": "Members",
  "leader.enterName": "Please enter a name",
  "leader.accuracyTitle": "{name}'s estimation accuracy (trend)",
  "leader.accuracyNote":
    "Read accuracy together with the breakdown of the work taken on. Numbers for people who take on difficult or large work tend to fluctuate, and that in itself is not a bad thing.",
  "leader.breakdownTitle": "Breakdown of assigned work",
  "leader.byDifficulty": "By difficulty",
  "leader.byVolume": "By volume",
  "leader.breakdownDiffRow": "Difficulty {label}: {count} tasks / {buckets} buckets",
  "leader.breakdownVolRow": "Volume {label}: {count} tasks / {buckets} buckets",
  "leader.breakdownAvg": " / avg actual ÷ re-estimate {avg}",
  "leader.taskHistory": "Assigned task history",
  "leader.noAssignedTasks": "No assigned tasks yet.",
  "leader.weekTitle": "Week View",
  "leader.weekNote":
    "Each member's bucket is shared across all projects. Numbers are filled / capacity; bold means in use, red means over capacity.",
  "leader.weekPrev": "Previous week",
  "leader.weekNext": "Next week",
  "leader.weekDate": "Date",
  "leader.weekMember": "Member",
  "leader.weekTotal": "Total",
  "leader.weekEmpty": "No members yet.",
  "leader.frameReasonKind": "Reason kind (required when changing the frame)",
  "leader.frameReasonKindAria": "Frame-change reason kind",
  "leader.frameReasonSelect": "Please select",
  "leader.frameChangeReason": "Reason: {kind}",
  "leader.memberEdit": "Edit member",
};

/* ---------------- member views ---------------- */

const memberJa = {
  "member.followSuffix": "（残り）",
  "member.groupFrag": "／{name}",
  "member.poolFrag": "／プール",
  "member.reEstimate": "再見積もり",
  "member.actual": "実績",
  "member.markDone": "完了にする",
  "member.closeIncomplete": "未完了で閉じる",
  "member.returnToPool": "プールに戻す",
  "member.closeNote":
    "今日の分は実績を記録して閉じます。残りは関連タスクとして新規に切れます（元のタスクとリンクされます）。",
  "member.todayActual": "今日の実績",
  "member.makeFollow": "残りを関連タスクにする",
  "member.followName": "関連タスク名",
  "member.followInitial": "関連タスクの事前見積もり",
  "member.closeWith": "この内容で閉じる",
  "member.putInDay": "この日に入れる",
  "member.resubmitOpen": "内容を修正して再申請する",
  "member.resubmitTitleAria": "再申請タイトル",
  "member.requestedInitial": "事前見積もりの希望",
  "member.resubmitComment": "再申請コメント（任意）",
  "member.resubmitCommentAria": "再申請コメント",
  "member.resubmitCommentPh": "否決コメントへの対応など",
  "member.resubmit": "再申請する",
  "member.bucketTitle": "{name} のバケット",
  "member.prevDay": "前日",
  "member.targetDate": "対象日",
  "member.nextDay": "翌日",
  "member.prevWeek": "前週",
  "member.nextWeek": "翌週",
  "member.weekDayAria": "{date}：詰めた量 {used} ／ 容量 {capacity}",
  "member.capacityLabel": "この日の容量（例外日は変更可）",
  "member.capacityAria": "容量",
  "member.filledLine": "詰めた量 {used} ／ 容量 {capacity}",
  "member.overCapacity": "（容量超過）",
  "member.nonWorkingBadge": "非勤務日（{kind}）",
  "member.nonWorkingNote": "非勤務日でもバケットは通常どおり使えます（容量も自動では変わりません）。",
  "member.bucketEmpty": "この日のバケットは空です。下のプールからタスクを引いてください。",
  "member.myUncertain": "担当中の不確実作業（予算制）",
  "member.recordConsumption": "消費を記録",
  "member.pullSection": "プールから引く",
  "member.poolNote":
    "自分の保有スキルに合うタスクを優先して並べています（選ぶ自由は残ります）。「先行待ち」と付いたタスクは、先行タスクが完了してから着手する順番です。",
  "member.poolEmptyLong":
    "プールにタスクがありません。リーダーが用意するのを待つか、下の申請から追加を依頼できます。",
  "member.requestSection": "タスク追加を申請（リーダー承認制）",
  "member.kindTask": "通常タスク",
  "member.kindUncertain": "不確実作業",
  "member.packOptionalAny": "所属パック（任意）",
  "member.requestTitleAria": "申請タイトル",
  "member.requestComment": "申請コメント（任意）",
  "member.requestCommentAria": "申請コメント",
  "member.requestCommentPh": "追加が必要な理由など",
  "member.interruptionSection": "割り込みを記録",
  "member.interruptionNote": "見積もりなし・実績だけを記録します。EVMには入りません。",
  "member.interruptionTitle": "割り込みの内容",
  "member.interruptionActual": "実績（バケット）",
  "member.recordInterruption": "割り込みとして記録",
  "member.interruptionRecorded": "割り込みを記録しました",
  "member.requestSent": "申請を送りました。リーダーの承認後にプールへ追加されます。",
  "member.sendRequest": "申請を送る",
  "member.myRequests": "自分の申請（履歴）",
  "member.metaPack": "／パック「{name}」",
  "member.metaPool": "／プール",
  "member.metaInitial": "／事前見積もり {v}",
  "member.metaBudget": "／予算 {v}",
  "member.myAccuracy": "自分の見積もり精度（推移）",
} as const;

const memberEn: Record<keyof typeof memberJa, string> = {
  "member.followSuffix": " (remainder)",
  "member.groupFrag": " / {name}",
  "member.poolFrag": " / Pool",
  "member.reEstimate": "Re-estimate",
  "member.actual": "Actual",
  "member.markDone": "Mark done",
  "member.closeIncomplete": "Close as incomplete",
  "member.returnToPool": "Return to pool",
  "member.closeNote":
    "Today's part is closed with its actual recorded. The remainder can be cut as a new follow-up task (linked to the original task).",
  "member.todayActual": "Today's actual",
  "member.makeFollow": "Make the remainder a follow-up task",
  "member.followName": "Follow-up task name",
  "member.followInitial": "Follow-up initial estimate",
  "member.closeWith": "Close with these values",
  "member.putInDay": "Add to this day",
  "member.resubmitOpen": "Edit and resubmit",
  "member.resubmitTitleAria": "Resubmission title",
  "member.requestedInitial": "Requested initial estimate",
  "member.resubmitComment": "Resubmission comment (optional)",
  "member.resubmitCommentAria": "Resubmission comment",
  "member.resubmitCommentPh": "How the rejection comments were addressed, etc.",
  "member.resubmit": "Resubmit",
  "member.bucketTitle": "{name}'s bucket",
  "member.prevDay": "Previous day",
  "member.targetDate": "Date",
  "member.nextDay": "Next day",
  "member.prevWeek": "Previous week",
  "member.nextWeek": "Next week",
  "member.weekDayAria": "{date}: filled {used} / capacity {capacity}",
  "member.capacityLabel": "Capacity for this day (can be changed for exception days)",
  "member.capacityAria": "Capacity",
  "member.filledLine": "Filled {used} / Capacity {capacity}",
  "member.overCapacity": "(over capacity)",
  "member.nonWorkingBadge": "Non-working day ({kind})",
  "member.nonWorkingNote": "Buckets work as usual on non-working days (capacity is not changed automatically).",
  "member.bucketEmpty": "This day's bucket is empty. Pull tasks from the pool below.",
  "member.myUncertain": "My uncertain work in progress (budget-based)",
  "member.recordConsumption": "Record consumption",
  "member.pullSection": "Pull from the pool",
  "member.poolNote":
    "Tasks matching your held skills come first (choice stays free). Tasks marked as waiting on a predecessor are started once their predecessor task is complete.",
  "member.poolEmptyLong":
    "The pool has no tasks. Wait for the leader to add some, or request an addition below.",
  "member.requestSection": "Request an addition (leader approval required)",
  "member.kindTask": "Regular task",
  "member.kindUncertain": "Uncertain work",
  "member.packOptionalAny": "Pack (optional)",
  "member.requestTitleAria": "Request title",
  "member.requestComment": "Request comment (optional)",
  "member.requestCommentAria": "Request comment",
  "member.requestCommentPh": "Why the addition is needed, etc.",
  "member.interruptionSection": "Record an interruption",
  "member.interruptionNote": "Actuals only, no estimate. Excluded from EVM.",
  "member.interruptionTitle": "What interrupted you",
  "member.interruptionActual": "Actual (buckets)",
  "member.recordInterruption": "Record interruption",
  "member.interruptionRecorded": "Interruption recorded",
  "member.requestSent": "Request sent. It will be added to the pool once the leader approves it.",
  "member.sendRequest": "Send request",
  "member.myRequests": "My requests (history)",
  "member.metaPack": " / Pack \"{name}\"",
  "member.metaPool": " / Pool",
  "member.metaInitial": " / Initial estimate {v}",
  "member.metaBudget": " / Budget {v}",
  "member.myAccuracy": "My estimation accuracy (trend)",
};

/* ---------------- working calendar ---------------- */

const calJa = {
  "cal.section": "勤務日カレンダー",
  "cal.monthLabel": "{y}年{m}月",
  "cal.note":
    "既定では土日が非勤務日です。用途は2つだけ：稲妻線などでの非勤務日の色分けと、パックの開始日などの自動計算で非勤務日を翌勤務日へ送ること。非勤務日でもバケットやタスクは置けますし、その日の容量が自動で0になることもありません。",
  "cal.prevMonth": "前月",
  "cal.nextMonth": "翌月",
  "cal.tapKindGroup": "タップで設定する種別",
  "cal.tapSets": "タップで設定：",
  "cal.markHoliday": "祝",
  "cal.markDayoff": "休",
  "cal.markWorking": "勤務",
  "cal.markWeekend": "週末",
  "cal.dayAria": "{date}（{label}）",
  "cal.tapHint":
    "日をタップ：勤務日→選択中の種別で非勤務日に、非勤務日→勤務日に、設定済みの日→既定に戻します。",
  "cal.addByDate": "日付を指定して追加",
  "cal.addDateAria": "追加する日付",
  "cal.addKindAria": "追加する種別",
  "cal.kindDayoff": "休日（非勤務日）",
  "cal.kindHoliday": "祝日（非勤務日）",
  "cal.kindWorking": "勤務日（上書き）",
  "cal.configured": "設定済みの日",
  "cal.kindOfAria": "{date} の種別",
  "cal.resetDefault": "既定に戻す",
} as const;

const calEn: Record<keyof typeof calJa, string> = {
  "cal.section": "Workday Calendar",
  "cal.monthLabel": "{month} {y}",
  "cal.note":
    "By default, Saturdays and Sundays are non-working days. The calendar has only two uses: shading non-working days in progress lines and similar views, and rolling dates such as pack start dates forward to the next working day in automatic calculations. You can still place buckets and tasks on non-working days, and capacity is never automatically set to 0.",
  "cal.prevMonth": "Previous month",
  "cal.nextMonth": "Next month",
  "cal.tapKindGroup": "Kind set by tapping",
  "cal.tapSets": "Tap sets:",
  "cal.markHoliday": "Hol",
  "cal.markDayoff": "Off",
  "cal.markWorking": "Work",
  "cal.markWeekend": "Wknd",
  "cal.dayAria": "{date} ({label})",
  "cal.tapHint":
    "Tap a day: a working day becomes a non-working day of the selected kind; a non-working day becomes a working day; a day with an override goes back to the default.",
  "cal.addByDate": "Add by specifying a date",
  "cal.addDateAria": "Date to add",
  "cal.addKindAria": "Kind to add",
  "cal.kindDayoff": "Day off (non-working day)",
  "cal.kindHoliday": "Holiday (non-working day)",
  "cal.kindWorking": "Working day (override)",
  "cal.configured": "Configured days",
  "cal.kindOfAria": "Kind for {date}",
  "cal.resetDefault": "Reset to default",
};

/* ---------------- LOE graduation ---------------- */

const loeJa = {
  "loe.decideToggle": "卒業／延長／やめる",
  "loe.reachedTitle": "予算を使い切りました",
  "loe.reachedNote":
    "自動では延長されません。「卒業させる／延長する／やめる」のどれにするか決めてください。",
  "loe.criteriaTitle": "卒業の目安（例）",
  "loe.criteria1": "判断材料が揃った",
  "loe.criteria2": "再現条件が分かった",
  "loe.criteria3": "1バケット以下に割れるようになった",
  "loe.criteriaNote":
    "条件はチームで決めてください。目安は強制ではありません。予算が残っていても卒業・終了できます。",
  "loe.graduate": "卒業させる",
  "loe.extend": "延長する",
  "loe.quit": "やめる",
  "loe.extendLeaderOnly":
    "延長（予算の追加）はリーダーが決めます。卒業・やめるは担当者も選べます。",
  "loe.finding": "調査結果（1行）",
  "loe.findingPh": "例：再現条件はキャッシュ競合。修正は1バケット以下に割れる",
  "loe.findingOptional": "調査結果（1行・任意）",
  "loe.taskTitle": "変換先タスク名",
  "loe.taskGoesToPack": "変換先タスクはパック「{name}」に入ります（プール状態）。",
  "loe.taskGoesToPool": "変換先タスクはプールに入ります。",
  "loe.returnedWill": "残り予算 {v} は返却されます。",
  "loe.returnedNone": "残り予算はありません（返却 0）。",
  "loe.graduateSubmit": "卒業して通常タスクにする",
  "loe.extendAmount": "追加する予算",
  "loe.extendNote":
    "予算 {budget} → {next} になります。誰が・いつ・いくつ追加したか履歴に残ります。",
  "loe.extendSubmit": "予算を追加して延長する",
  "loe.quitNote": "終了として記録します。変換先タスクは作られません。",
  "loe.quitSubmit": "やめて終了する",
  "loe.close": "閉じる",
  "loe.statusGraduated": "卒業済み",
  "loe.statusQuit": "終了（やめた）",
  "loe.findingLine": "調査結果：{text}",
  "loe.convertedTo": "変換先タスク「{title}」",
  "loe.returnedLine": "返却した予算 {v}",
  "loe.history": "予算の履歴（{count}件）",
  "loe.historyExtended": "{when}　{name} が +{amount} 追加（予算 {budget}）",
  "loe.historyGraduated": "{when}　{name} が卒業（返却 {amount}）",
  "loe.historyQuit": "{when}　{name} がやめた（返却 {amount}）",
  "loe.unknownActor": "不明",
  "loe.graduatedFrom": "LOE「{title}」から卒業",
  "loe.needFinding": "調査結果を1行入力してください",
  "loe.needTaskTitle": "変換先タスク名を入力してください",
};

const loeEn: Record<keyof typeof loeJa, string> = {
  "loe.decideToggle": "Graduate / extend / quit",
  "loe.reachedTitle": "Budget used up",
  "loe.reachedNote":
    "It is never extended automatically. Choose one: graduate, extend, or quit.",
  "loe.criteriaTitle": "Graduation guideposts (examples)",
  "loe.criteria1": "Enough material to decide",
  "loe.criteria2": "Reproduction conditions are known",
  "loe.criteria3": "It can now be split into tasks of 1 bucket or less",
  "loe.criteriaNote":
    "The team sets its own conditions; these guideposts are not enforced. You can graduate or finish while budget remains.",
  "loe.graduate": "Graduate",
  "loe.extend": "Extend",
  "loe.quit": "Quit",
  "loe.extendLeaderOnly":
    "Extending (adding budget) is the leader's call. The assignee can also choose to graduate or quit.",
  "loe.finding": "Finding (one line)",
  "loe.findingPh": "e.g. Cause is a cache race; the fix splits into ≤1 bucket",
  "loe.findingOptional": "Finding (one line, optional)",
  "loe.taskTitle": "Converted task title",
  "loe.taskGoesToPack": "The converted task goes into pack \"{name}\" (pool status).",
  "loe.taskGoesToPool": "The converted task goes into the pool.",
  "loe.returnedWill": "The remaining budget {v} will be handed back.",
  "loe.returnedNone": "No budget remains (0 handed back).",
  "loe.graduateSubmit": "Graduate into a regular task",
  "loe.extendAmount": "Budget to add",
  "loe.extendNote":
    "Budget {budget} → {next}. Who added how much, and when, stays in the history.",
  "loe.extendSubmit": "Add budget and extend",
  "loe.quitNote": "Recorded as finished. No converted task is created.",
  "loe.quitSubmit": "Quit and finish",
  "loe.close": "Close",
  "loe.statusGraduated": "Graduated",
  "loe.statusQuit": "Finished (quit)",
  "loe.findingLine": "Finding: {text}",
  "loe.convertedTo": "Converted task \"{title}\"",
  "loe.returnedLine": "Budget handed back: {v}",
  "loe.history": "Budget history ({count})",
  "loe.historyExtended": "{when}  {name} added +{amount} (budget {budget})",
  "loe.historyGraduated": "{when}  {name} graduated (handed back {amount})",
  "loe.historyQuit": "{when}  {name} quit (handed back {amount})",
  "loe.unknownActor": "Unknown",
  "loe.graduatedFrom": "Graduated from LOE \"{title}\"",
  "loe.needFinding": "Please enter a one-line finding",
  "loe.needTaskTitle": "Please enter the converted task title",
};

/* ---------------- assembly ---------------- */

const ja = {
  ...commonJa,
  ...appJa,
  ...authJa,
  ...uiJa,
  ...libJa,
  ...leaderJa,
  ...memberJa,
  ...calJa,
  ...loeJa,
} as const;

export type MsgKey = keyof typeof ja;

const en: Record<MsgKey, string> = {
  ...commonEn,
  ...appEn,
  ...authEn,
  ...uiEn,
  ...libEn,
  ...leaderEn,
  ...memberEn,
  ...calEn,
  ...loeEn,
};

const DICTS: Record<Lang, Record<MsgKey, string>> = { ja, en };

export function translate(
  lang: Lang,
  key: MsgKey,
  params?: Record<string, string | number>,
): string {
  let s = DICTS[lang][key] ?? ja[key];
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      s = s.replaceAll(`{${k}}`, String(v));
    }
  }
  return s;
}

/** Translate using the currently selected language (module-level mirror). */
export function t(key: MsgKey, params?: Record<string, string | number>): string {
  return translate(currentLang, key, params);
}

/* ---------------- React binding ---------------- */

interface LangContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: typeof t;
}

const LangContext = createContext<LangContextValue>({
  lang: "ja",
  setLang: () => {},
  t,
});

export function LangProvider(props: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => currentLang);
  const setLang = (l: Lang) => {
    currentLang = l;
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      // Storage may be unavailable; the in-memory choice still applies.
    }
    setLangState(l);
  };
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = translate(lang, "app.title");
  }, [lang]);
  const value = useMemo<LangContextValue>(() => ({ lang, setLang, t }), [lang]);
  return <LangContext.Provider value={value}>{props.children}</LangContext.Provider>;
}

export function useLang(): LangContextValue {
  return useContext(LangContext);
}
