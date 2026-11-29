// Typed RPC client (standalone fetch implementation).
//
// Types come straight from `server/src/actions.ts` — no codegen.
// Calling `api.someAction(args)` POSTs `{action, args}` to `./actions`
// and resolves with the handler's return value; a server error rejects
// with an Error carrying the server's message.
//
// `import type { Actions }` is type-only by design: the client bundle
// never pulls in any server runtime (bun:sqlite, file APIs, etc.). With
// `verbatimModuleSyntax: true`, dropping `type` is a compile error.

import type { z } from "zod";
import type { Actions } from "../../server/src/actions";
import { readStoredLang } from "./i18n";

type ActionsMap = typeof Actions;

export type ApiRequest<_Client, K extends keyof ActionsMap> = z.infer<
  ActionsMap[K]["request"]
>;

export type ApiResponse<_Client, K extends keyof ActionsMap> = Awaited<
  ReturnType<ActionsMap[K]["handler"]>
>;

export type ActionClient = {
  [K in keyof ActionsMap]: (
    args: z.infer<ActionsMap[K]["request"]>,
  ) => Promise<Awaited<ReturnType<ActionsMap[K]["handler"]>>>;
};

async function callAction(action: string, args: unknown): Promise<unknown> {
  const res = await fetch("./actions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    // `lang` rides along outside `args` so the server can localize its
    // error messages without polluting the action schemas.
    body: JSON.stringify({ action, args, lang: readStoredLang() }),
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
  return data;
}

export const api: ActionClient = new Proxy(
  {},
  {
    get(_target, prop) {
      if (typeof prop !== "string") return undefined;
      return (args: unknown) => callAction(prop, args);
    },
  },
) as ActionClient;

/* ---------------- auth (separate /auth endpoints) ---------------- */

export interface AuthUser {
  id: number;
  name: string;
  role: "leader" | "member";
}

export interface AuthMember {
  id: number;
  name: string;
  role: "leader" | "member";
  hasPassword: boolean;
}

async function authJson(res: Response): Promise<unknown> {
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
  return data;
}

export const authApi = {
  /** Current session user, or null when not logged in. */
  async me(): Promise<AuthUser | null> {
    const res = await fetch(`./auth/me?lang=${readStoredLang()}`);
    if (res.status === 401) return null;
    return (await authJson(res)) as AuthUser;
  },
  /** Roster for the login screen (names and roles only, never hashes). */
  async members(): Promise<AuthMember[]> {
    const res = await fetch("./auth/members");
    return (await authJson(res)) as AuthMember[];
  },
  async login(memberId: number, password: string): Promise<AuthUser> {
    const res = await fetch("./auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ memberId, password, lang: readStoredLang() }),
    });
    return (await authJson(res)) as AuthUser;
  },
  async logout(): Promise<void> {
    await fetch("./auth/logout", { method: "POST" });
  },
  /** Changes the logged-in member's own password (current session survives). */
  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    const res = await fetch("./auth/change-password", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword, lang: readStoredLang() }),
    });
    await authJson(res);
  },
};
