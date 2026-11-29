// Password login for members, kept separate from the /actions RPC.
//
// - Passwords belong to rows of the members table and are stored only
//   as Bun.password hashes (members.password_hash). A leader sets or
//   resets them through the setMemberPassword action.
// - A successful login creates a row in the sessions table whose id is
//   an unguessable random token, delivered to the browser as the
//   httpOnly cookie `bpm_session` (SameSite=Lax, Path=/, 7 days).
// - Endpoints: GET /auth/members (login-screen roster, no hashes),
//   POST /auth/login, POST /auth/logout, GET /auth/me,
//   POST /auth/change-password (own password; other sessions revoked).
//
// Bootstrap: while NO member has a password set yet, the app cannot be
// logged into at all, so index.ts lets /actions through without a
// session (as a leader) until the first password exists. That window is
// the initial-setup mode; it closes permanently once any password is
// set.

import { and, eq, ne } from "drizzle-orm";
import { db } from "./db";
import type { Lang } from "./runtime";
import * as schema from "./schema";

export const SESSION_COOKIE = "bpm_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const AUTH_ERR = {
  loginRequired: { ja: "ログインが必要です", en: "Login required" },
  memberNotFound: { ja: "メンバーが見つかりません", en: "Member not found" },
  passwordNotSet: {
    ja: "パスワードが設定されていません",
    en: "No password has been set for this member",
  },
  invalidCredentials: { ja: "パスワードが違います", en: "Incorrect password" },
  wrongCurrentPassword: {
    ja: "現在のパスワードが違います",
    en: "Current password is incorrect",
  },
  passwordTooShort: {
    ja: "パスワードは6文字以上で入力してください",
    en: "Password must be at least 6 characters",
  },
  invalidRequest: { ja: "リクエストが不正です", en: "Invalid request" },
} as const;

type AuthErrKey = keyof typeof AUTH_ERR;

export function authMsg(lang: Lang, key: AuthErrKey): string {
  return AUTH_ERR[key][lang];
}

export interface AuthedUser {
  id: number;
  name: string;
  role: "leader" | "member";
}

function readCookie(req: Request, name: string): string | null {
  const header = req.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const eqAt = part.indexOf("=");
    if (eqAt < 0) continue;
    if (part.slice(0, eqAt).trim() === name) {
      return decodeURIComponent(part.slice(eqAt + 1).trim());
    }
  }
  return null;
}

function sessionCookieHeader(token: string): string {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_TTL_MS / 1000}`;
}

function clearedCookieHeader(): string {
  return `${SESSION_COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`;
}

function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Resolves the session cookie to a member; expired sessions are deleted. */
export async function getSessionUser(req: Request): Promise<AuthedUser | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const [session] = await db
    .select()
    .from(schema.sessions)
    .where(eq(schema.sessions.id, token));
  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    return null;
  }
  const [member] = await db
    .select()
    .from(schema.members)
    .where(eq(schema.members.id, session.memberId));
  if (!member) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    return null;
  }
  return { id: member.id, name: member.name, role: member.role };
}

/** True while no member has a password: the initial-setup window. */
export async function isBootstrapMode(): Promise<boolean> {
  const rows = await db
    .select({ passwordHash: schema.members.passwordHash })
    .from(schema.members);
  return rows.every((r) => r.passwordHash == null);
}

function langOf(value: unknown): Lang {
  return value === "en" ? "en" : "ja";
}

/** Handles the /auth/* endpoints. Callers route by pathname prefix. */
export async function handleAuthRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;

  if (path === "/auth/members" && req.method === "GET") {
    const rows = await db
      .select({
        id: schema.members.id,
        name: schema.members.name,
        role: schema.members.role,
        passwordHash: schema.members.passwordHash,
      })
      .from(schema.members)
      .orderBy(schema.members.id);
    return Response.json(
      rows.map((r) => ({
        id: r.id,
        name: r.name,
        role: r.role,
        hasPassword: r.passwordHash != null,
      })),
    );
  }

  if (path === "/auth/login" && req.method === "POST") {
    let body: { memberId?: unknown; password?: unknown; lang?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return Response.json({ error: authMsg("ja", "invalidRequest") }, { status: 400 });
    }
    const lang = langOf(body?.lang);
    const memberId = body?.memberId;
    const password = body?.password;
    if (typeof memberId !== "number" || !Number.isInteger(memberId) || typeof password !== "string") {
      return Response.json({ error: authMsg(lang, "invalidRequest") }, { status: 400 });
    }
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, memberId));
    if (!member) {
      return Response.json({ error: authMsg(lang, "memberNotFound") }, { status: 401 });
    }
    if (member.passwordHash == null) {
      return Response.json({ error: authMsg(lang, "passwordNotSet") }, { status: 400 });
    }
    const ok = await Bun.password.verify(password, member.passwordHash);
    if (!ok) {
      return Response.json({ error: authMsg(lang, "invalidCredentials") }, { status: 401 });
    }
    const token = newToken();
    const now = new Date();
    await db.insert(schema.sessions).values({
      id: token,
      memberId: member.id,
      createdAt: now,
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    });
    return Response.json(
      { id: member.id, name: member.name, role: member.role },
      { headers: { "set-cookie": sessionCookieHeader(token) } },
    );
  }

  if (path === "/auth/logout" && req.method === "POST") {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) {
      await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
    }
    return Response.json(
      { ok: true },
      { headers: { "set-cookie": clearedCookieHeader() } },
    );
  }

  if (path === "/auth/change-password" && req.method === "POST") {
    let body: { currentPassword?: unknown; newPassword?: unknown; lang?: unknown };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return Response.json({ error: authMsg("ja", "invalidRequest") }, { status: 400 });
    }
    const lang = langOf(body?.lang);
    const user = await getSessionUser(req);
    if (!user) {
      return Response.json({ error: authMsg(lang, "loginRequired") }, { status: 401 });
    }
    const currentPassword = body?.currentPassword;
    const newPassword = body?.newPassword;
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return Response.json({ error: authMsg(lang, "invalidRequest") }, { status: 400 });
    }
    const [member] = await db
      .select()
      .from(schema.members)
      .where(eq(schema.members.id, user.id));
    if (!member) {
      return Response.json({ error: authMsg(lang, "memberNotFound") }, { status: 401 });
    }
    if (member.passwordHash == null) {
      return Response.json({ error: authMsg(lang, "passwordNotSet") }, { status: 400 });
    }
    const ok = await Bun.password.verify(currentPassword, member.passwordHash);
    if (!ok) {
      return Response.json({ error: authMsg(lang, "wrongCurrentPassword") }, { status: 401 });
    }
    if (newPassword.length < 6) {
      return Response.json({ error: authMsg(lang, "passwordTooShort") }, { status: 400 });
    }
    const passwordHash = await Bun.password.hash(newPassword);
    await db
      .update(schema.members)
      .set({ passwordHash })
      .where(eq(schema.members.id, member.id));
    // Revoke the member's other sessions; the current one stays valid.
    const token = readCookie(req, SESSION_COOKIE);
    await db
      .delete(schema.sessions)
      .where(
        token
          ? and(eq(schema.sessions.memberId, member.id), ne(schema.sessions.id, token))
          : eq(schema.sessions.memberId, member.id),
      );
    return Response.json({ ok: true });
  }

  if (path === "/auth/me" && req.method === "GET") {
    const user = await getSessionUser(req);
    if (!user) {
      const lang = langOf(url.searchParams.get("lang"));
      return Response.json({ error: authMsg(lang, "loginRequired") }, { status: 401 });
    }
    return Response.json(user);
  }

  return Response.json({ error: "Not found" }, { status: 404 });
}
