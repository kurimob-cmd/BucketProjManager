// Bucket-based project management: shell with password login. The
// logged-in member IS the perspective — leaders get the leader
// screens, members get their own bucket screen. While no member has a
// password yet (initial setup), the server lets requests through and
// the shell opens in leader mode so the first accounts and passwords
// can be created.

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, authApi } from "./api";
import { useLang } from "./i18n";
import { computeAlerts, parseSkillsInput, type State } from "./lib";
import { AlertsBanner, Card, ErrText, FIELDS, SkillsInput } from "./ui";
import { ApprovalsView, CalendarView, GroupsView, LightningView, MembersView, ProjectView, WeekView } from "./LeaderViews";
import { MyBucketView } from "./MemberViews";

// Standalone replacement for the SDK's SafeAreaTopScrim: a plain spacer
// that reserves the device's top safe-area inset (zero on desktop).
function SafeAreaTopScrim(props: { backgroundColor: string }) {
  return (
    <div
      aria-hidden="true"
      style={{
        backgroundColor: props.backgroundColor,
        height: "env(safe-area-inset-top)",
      }}
    />
  );
}

// Language switcher shown in the header on every screen. The language
// names themselves are intentionally not translated.
function LangToggle() {
  const { lang, setLang, t } = useLang();
  const btn = (active: boolean) =>
    `px-3 py-1.5 text-sm ${
      active
        ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]"
        : "text-[var(--text)]"
    }`;
  return (
    <div className="block">
      <span className="text-xs text-[var(--dim)]">{t("app.langGroup")}</span>
      <div
        role="group"
        aria-label={t("app.langGroup")}
        className="mt-0.5 flex overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface)]"
      >
        <button type="button" className={btn(lang === "ja")} onClick={() => setLang("ja")}>
          日本語
        </button>
        <button type="button" className={btn(lang === "en")} onClick={() => setLang("en")}>
          English
        </button>
      </div>
    </div>
  );
}

function SetupPanel(props: { state: State }) {
  const { t } = useLang();
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["state"] });
  const [err, setErr] = useState<string | null>(null);
  const [projectName, setProjectName] = useState("");
  const [memberName, setMemberName] = useState("");
  const [memberRole, setMemberRole] = useState<"leader" | "member">("leader");
  const [memberSkills, setMemberSkills] = useState("");
  const addProject = useMutation({
    mutationFn: async () => await api.createProject({ name: projectName.trim() }),
    onSuccess: () => {
      refresh();
      setProjectName("");
    },
    onError: (e) => setErr(e.message),
  });
  const addMember = useMutation({
    mutationFn: async () =>
      await api.createMember({
        name: memberName.trim(),
        role: memberRole,
        skills: parseSkillsInput(memberSkills),
      }),
    onSuccess: () => {
      refresh();
      setMemberName("");
      setMemberSkills("");
    },
    onError: (e) => setErr(e.message),
  });
  return (
    <Card className="mt-6">
      <h2 className="text-base font-bold text-[var(--text)]">{t("app.setupTitle")}</h2>
      <p className="mt-1 text-sm text-[var(--dim)]">{t("app.setupIntro")}</p>
      {props.state.projects.length === 0 ? (
        <div className="mt-4">
          <label className="block">
            <span className="text-xs text-[var(--dim)]">{t("app.projectName")}</span>
            <input
              {...FIELDS.createProject.name}
              aria-label={t("app.projectName")}
              className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
            />
          </label>
          <button
            type="button"
            className="mt-2 rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!projectName.trim() || addProject.isPending}
            onClick={() => addProject.mutate()}
          >
            {t("app.createProject")}
          </button>
        </div>
      ) : null}
      {props.state.members.length === 0 ? (
        <div className="mt-4">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.nameLabel")}</span>
              <input
                {...FIELDS.createMember.name}
                aria-label={t("app.memberName")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={memberName}
                onChange={(e) => setMemberName(e.target.value)}
              />
            </label>
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.roleLabel")}</span>
              <select
                aria-label={t("common.roleLabel")}
                className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={memberRole}
                onChange={(e) => setMemberRole(e.target.value as "leader" | "member")}
              >
                <option value="leader">{t("common.leader")}</option>
                <option value="member">{t("common.member")}</option>
              </select>
            </label>
            <SkillsInput
              label={t("common.skillsLabel")}
              value={memberSkills}
              onChange={setMemberSkills}
              name={FIELDS.createMember.skills.name}
            />
          </div>
          <button
            type="button"
            className="mt-2 min-h-[44px] rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
            disabled={!memberName.trim() || addMember.isPending}
            onClick={() => addMember.mutate()}
          >
            {t("app.addPerson")}
          </button>
        </div>
      ) : null}
      <ErrText text={err} />
    </Card>
  );
}

function LoginScreen() {
  const { t } = useLang();
  const qc = useQueryClient();
  const membersQuery = useQuery({
    queryKey: ["authMembers"],
    queryFn: () => authApi.members(),
    retry: false,
  });
  const [memberId, setMemberId] = useState<number | null>(null);
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const members = membersQuery.data ?? [];
  const selected = members.find((m) => m.id === memberId) ?? members[0] ?? null;
  const login = useMutation({
    mutationFn: async () => await authApi.login(selected!.id, password),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["state"] });
    },
    onError: (e) => setErr(e.message),
  });
  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 py-10">
        <div className="flex justify-end">
          <LangToggle />
        </div>
        <Card className="mt-6">
          <h1 className="text-base font-bold text-[var(--text)]">{t("auth.loginTitle")}</h1>
          <p className="mt-1 text-sm text-[var(--dim)]">{t("auth.loginIntro")}</p>
          {membersQuery.isPending ? (
            <p className="mt-4 text-sm text-[var(--dim)]">{t("app.loading")}</p>
          ) : members.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--dim)]">{t("auth.noMembers")}</p>
          ) : (
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="text-xs text-[var(--dim)]">{t("auth.memberLabel")}</span>
                <select
                  aria-label={t("auth.memberLabel")}
                  className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                  value={selected?.id ?? ""}
                  onChange={(e) => {
                    setMemberId(Number(e.target.value));
                    setErr(null);
                  }}
                >
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {t("auth.currentUser", {
                        name: m.name,
                        role: t(m.role === "leader" ? "common.leader" : "common.member"),
                      })}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs text-[var(--dim)]">{t("auth.passwordLabel")}</span>
                <input
                  type="password"
                  aria-label={t("auth.passwordLabel")}
                  className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && selected?.hasPassword && password) {
                      login.mutate();
                    }
                  }}
                />
              </label>
              {selected && !selected.hasPassword ? (
                <p className="text-sm text-[var(--danger)]">{t("auth.noPasswordNote")}</p>
              ) : null}
              <ErrText text={err} />
              <button
                type="button"
                className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
                disabled={!selected || !selected.hasPassword || !password || login.isPending}
                onClick={() => login.mutate()}
              >
                {t("auth.loginButton")}
              </button>
            </div>
          )}
        </Card>
      </main>
    </div>
  );
}

function ChangePasswordPanel(props: { onDone: () => void; onCancel: () => void }) {
  const { t } = useLang();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const change = useMutation({
    mutationFn: async () => await authApi.changePassword(current, next),
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setConfirm("");
      setErr(null);
      props.onDone();
    },
    onError: (e) => setErr(e.message),
  });
  const submit = () => {
    if (next.length < 6) {
      setErr(t("auth.passwordTooShort"));
      return;
    }
    if (next !== confirm) {
      setErr(t("auth.passwordMismatch"));
      return;
    }
    setErr(null);
    change.mutate();
  };
  const fields: Array<{ label: string; value: string; set: (v: string) => void }> = [
    { label: t("auth.currentPasswordLabel"), value: current, set: setCurrent },
    { label: t("auth.newPasswordLabel"), value: next, set: setNext },
    { label: t("auth.confirmPasswordLabel"), value: confirm, set: setConfirm },
  ];
  return (
    <Card className="mt-3">
      <h2 className="text-base font-bold text-[var(--text)]">{t("auth.changePasswordButton")}</h2>
      <div className="mt-3 max-w-sm space-y-3">
        {fields.map((f) => (
          <label key={f.label} className="block">
            <span className="text-xs text-[var(--dim)]">{f.label}</span>
            <input
              type="password"
              aria-label={f.label}
              className="mt-0.5 w-full rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
              value={f.value}
              onChange={(e) => f.set(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && current && next && confirm) submit();
              }}
            />
          </label>
        ))}
      </div>
      <ErrText text={err} />
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
          disabled={!current || !next || !confirm || change.isPending}
          onClick={submit}
        >
          {t("auth.changePasswordButton")}
        </button>
        <button
          type="button"
          className="px-2 py-2 text-sm text-[var(--dim)] underline"
          onClick={props.onCancel}
        >
          {t("common.cancel")}
        </button>
      </div>
    </Card>
  );
}

export function App() {
  const { t } = useLang();
  const qc = useQueryClient();
  const meQuery = useQuery({ queryKey: ["me"], queryFn: () => authApi.me(), retry: false });
  const stateQuery = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
    retry: false,
  });
  const [projectId, setProjectId] = useState<number | null>(null);
  const [leaderTab, setLeaderTab] = useState<"groups" | "approvals" | "lightning" | "week" | "project" | "members" | "calendar" | "bucket">("groups");
  const [memberTab, setMemberTab] = useState<"bucket" | "status">("bucket");
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [showPwForm, setShowPwForm] = useState(false);
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [newProjectName, setNewProjectName] = useState("");
  const [headerErr, setHeaderErr] = useState<string | null>(null);

  const state = stateQuery.data;
  const selectedProjectId = useMemo(() => {
    if (!state) return null;
    if (projectId != null && state.projects.some((p) => p.id === projectId)) return projectId;
    return state.projects[0]?.id ?? null;
  }, [state, projectId]);

  const alerts = useMemo(() => {
    if (!state || selectedProjectId == null) return [];
    return computeAlerts(state, selectedProjectId);
  }, [state, selectedProjectId]);

  const addProject = useMutation({
    mutationFn: async () => await api.createProject({ name: newProjectName.trim() }),
    onSuccess: (r) => {
      qc.invalidateQueries({ queryKey: ["state"] });
      setProjectId(r.id);
      setNewProjectName("");
      setShowProjectForm(false);
    },
    onError: (e) => setHeaderErr(e.message),
  });
  const deleteProject = useMutation({
    mutationFn: async (id: number) => await api.deleteProject({ id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["state"] });
      setProjectId(null);
    },
    onError: (e) => setHeaderErr(e.message),
  });
  const logout = useMutation({
    mutationFn: async () => await authApi.logout(),
    onSuccess: () => {
      qc.invalidateQueries();
    },
    onError: (e) => setHeaderErr(e.message),
  });

  const user = meQuery.data ?? null;
  // Initial-setup mode: nobody has a password yet, so the server let
  // getState through without a session; the shell opens as a leader.
  const bootstrap = user == null && stateQuery.data != null;
  const isLeader = bootstrap || user?.role === "leader";

  if (meQuery.isPending || stateQuery.isPending) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto max-w-3xl px-4 py-10">
          <div className="flex justify-end">
            <LangToggle />
          </div>
          <p className="text-sm text-[var(--dim)]">{t("app.loading")}</p>
        </main>
      </div>
    );
  }
  if (user == null && !bootstrap) {
    return <LoginScreen />;
  }
  if (stateQuery.error || !state) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <main className="mx-auto max-w-3xl px-4 py-10">
          <div className="flex justify-end">
            <LangToggle />
          </div>
          <p className="text-sm text-[var(--danger)]">
            {t("app.loadFailed", { msg: stateQuery.error?.message ?? t("app.unknownError") })}
          </p>
        </main>
      </div>
    );
  }

  const me = user ? (state.members.find((m) => m.id === user.id) ?? null) : null;
  const pendingCount = state.approvals.filter((a) => a.status === "pending").length;
  const ready = state.projects.length > 0 && state.members.length > 0;

  const leaderTabs: Array<{ key: typeof leaderTab; label: string }> = [
    { key: "groups", label: t("app.tabPacks") },
    {
      key: "approvals",
      label: pendingCount > 0 ? t("app.tabApprovalsCount", { n: pendingCount }) : t("app.tabApprovals"),
    },
    { key: "lightning", label: t("app.tabLightning") },
    { key: "week", label: t("app.tabWeek") },
    { key: "project", label: t("app.tabProject") },
    { key: "members", label: t("app.tabMembers") },
    { key: "calendar", label: t("app.tabCalendar") },
    { key: "bucket", label: t("app.tabMyBucket") },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto max-w-3xl px-4 pb-10">
        <div className="flex flex-wrap items-end gap-2 pt-4">
          {user ? (
            <div className="flex items-center gap-2 pb-1">
              <span className="text-sm font-bold text-[var(--text)]">
                {t("auth.currentUser", {
                  name: user.name,
                  role: t(user.role === "leader" ? "common.leader" : "common.member"),
                })}
              </span>
              <button
                type="button"
                className="py-1.5 text-sm text-[var(--accent-ink)] underline"
                onClick={() => logout.mutate()}
              >
                {t("auth.logoutButton")}
              </button>
              <button
                type="button"
                className="py-1.5 text-sm text-[var(--accent-ink)] underline"
                onClick={() => {
                  setShowPwForm((v) => !v);
                  setPwMsg(null);
                }}
              >
                {t("auth.changePasswordButton")}
              </button>
            </div>
          ) : null}
          {state.projects.length > 0 ? (
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("common.projectLabel")}</span>
              <select
                aria-label={t("common.projectLabel")}
                className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={selectedProjectId ?? ""}
                onChange={(e) => setProjectId(Number(e.target.value))}
              >
                {state.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {isLeader ? (
            <button
              type="button"
              className="py-1.5 text-sm text-[var(--accent-ink)] underline"
              onClick={() => setShowProjectForm((v) => !v)}
            >
              {t("app.addProject")}
            </button>
          ) : null}
          <LangToggle />
        </div>
        {user && showPwForm ? (
          <ChangePasswordPanel
            onDone={() => {
              setShowPwForm(false);
              setPwMsg(t("auth.passwordChanged"));
            }}
            onCancel={() => setShowPwForm(false)}
          />
        ) : null}
        {pwMsg ? <p className="mt-2 text-sm text-[var(--accent-ink)]">{pwMsg}</p> : null}
        {showProjectForm && isLeader ? (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <label className="block">
              <span className="text-xs text-[var(--dim)]">{t("app.newProjectName")}</span>
              <input
                {...FIELDS.createProject.name}
                aria-label={t("app.newProjectName")}
                className="mt-0.5 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm text-[var(--text)]"
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-[var(--on-accent)] disabled:opacity-50"
              disabled={!newProjectName.trim() || addProject.isPending}
              onClick={() => addProject.mutate()}
            >
              {t("common.create")}
            </button>
            {selectedProjectId != null ? (
              <button
                type="button"
                className="px-2 py-2 text-sm text-[var(--danger)]"
                onClick={() => deleteProject.mutate(selectedProjectId)}
              >
                {t("app.deleteSelectedProject")}
              </button>
            ) : null}
          </div>
        ) : null}
        <ErrText text={headerErr} />
        {bootstrap ? (
          <p className="mt-3 rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text)]">
            {t("auth.setupModeNote")}
          </p>
        ) : null}

        {!ready ? <SetupPanel state={state} /> : null}

        {ready && isLeader ? (
          <>
            <nav aria-label={t("app.navLeader")} className="mt-4 flex flex-wrap gap-1">
              {leaderTabs.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={`rounded-full px-3 py-1.5 text-sm ${
                    leaderTab === tab.key
                      ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]"
                      : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                  }`}
                  onClick={() => setLeaderTab(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
            {leaderTab !== "members" && leaderTab !== "approvals" && leaderTab !== "calendar" && leaderTab !== "week" && leaderTab !== "bucket" ? (
              <AlertsBanner alerts={alerts} />
            ) : null}
            {leaderTab === "groups" && selectedProjectId != null ? (
              <GroupsView state={state} projectId={selectedProjectId} meId={me?.id ?? 0} />
            ) : null}
            {leaderTab === "approvals" ? <ApprovalsView state={state} /> : null}
            {leaderTab === "lightning" && selectedProjectId != null ? (
              <LightningView state={state} projectId={selectedProjectId} />
            ) : null}
            {leaderTab === "week" ? <WeekView state={state} /> : null}
            {leaderTab === "project" && selectedProjectId != null ? (
              <ProjectView
                state={state}
                projectId={selectedProjectId}
                showDataTransfer={user?.role === "leader"}
              />
            ) : null}
            {leaderTab === "members" ? <MembersView state={state} /> : null}
            {leaderTab === "calendar" ? <CalendarView state={state} /> : null}
            {leaderTab === "bucket" && me ? <MyBucketView state={state} me={me} /> : null}
          </>
        ) : null}

        {ready && !isLeader && me ? (
          <>
            <nav aria-label={t("app.navMember")} className="mt-4 flex flex-wrap gap-1">
              <button
                type="button"
                className={`rounded-full px-3 py-1.5 text-sm ${
                  memberTab === "bucket"
                    ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                }`}
                onClick={() => setMemberTab("bucket")}
              >
                {t("app.tabMyBucket")}
              </button>
              <button
                type="button"
                className={`rounded-full px-3 py-1.5 text-sm ${
                  memberTab === "status"
                    ? "bg-[var(--accent)] font-bold text-[var(--on-accent)]"
                    : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                }`}
                onClick={() => setMemberTab("status")}
              >
                {t("app.tabProjectStatus")}
              </button>
            </nav>
            {memberTab === "bucket" ? <MyBucketView state={state} me={me} /> : null}
            {memberTab === "status" && selectedProjectId != null ? (
              <div>
                <ProjectView state={state} projectId={selectedProjectId} />
                <LightningView state={state} projectId={selectedProjectId} />
              </div>
            ) : null}
          </>
        ) : null}

      </main>
    </div>
  );
}
