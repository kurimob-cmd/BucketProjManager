// Standalone HTTP server (Bun.serve).
//
// - POST /auth/* handles password login (see auth.ts): members log in
//   with a leader-issued password and get a server-side session in the
//   httpOnly `bpm_session` cookie.
// - POST /actions accepts {action, args}, validates the args against
//   the action's zod schema, runs the handler and returns its result
//   as JSON. Login is required: without a valid session the request is
//   rejected with 401 (except during initial setup, while no member
//   has a password yet — see auth.ts). Handler errors are returned as
//   {error: message} with status 400.
// - GET /export and POST /import handle data backup & restore
//   (see data-transfer.ts). Both require a logged-in leader.
// - Everything else is served from client/dist (the built client),
//   with an SPA fallback to index.html.
//
// PORT (default 3000) and DATABASE_PATH (default ./data/app.db) are
// read from the environment.

import path from "node:path";
import { Actions } from "./actions";
import { authMsg, getSessionUser, handleAuthRequest, isBootstrapMode } from "./auth";
import { handleDataTransferRequest } from "./data-transfer";
import { errorMessage, runAction } from "./runtime";

const port = Number(process.env.PORT ?? 3000);
const clientDir = path.join(import.meta.dir, "..", "..", "client", "dist");

async function serveStatic(pathname: string): Promise<Response> {
  const rel = decodeURIComponent(pathname).replace(/^\/+/, "");
  const filePath = path.join(clientDir, rel === "" ? "index.html" : rel);
  if (filePath.startsWith(clientDir)) {
    const file = Bun.file(filePath);
    if (await file.exists()) {
      return new Response(file);
    }
  }
  // SPA fallback: unknown paths get the app shell.
  const index = Bun.file(path.join(clientDir, "index.html"));
  if (await index.exists()) {
    return new Response(index, {
      headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
  return new Response("Client not built yet. Run `bun run build` first.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

const server = Bun.serve({
  port,
  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/auth/")) {
      return handleAuthRequest(req);
    }
    if (url.pathname === "/export" || url.pathname === "/import") {
      return handleDataTransferRequest(req);
    }
    if (url.pathname === "/actions") {
      if (req.method !== "POST") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }
      let lang: "ja" | "en" = "ja";
      try {
        const body = (await req.json()) as {
          action?: unknown;
          args?: unknown;
          lang?: unknown;
        };
        if (typeof body?.action !== "string") {
          return Response.json(
            { error: "Request body must be {action, args}" },
            { status: 400 },
          );
        }
        // The client sends its selected UI language outside `args`; the
        // server localizes its error messages accordingly.
        lang = body.lang === "en" ? "en" : "ja";
        // Login gate: every action needs a session, except during the
        // initial-setup window (no member has a password yet), where
        // requests run as a virtual leader so the first accounts and
        // passwords can be created from the UI.
        const sessionUser = await getSessionUser(req);
        let user: { id: number; role: "leader" | "member" } | null = sessionUser
          ? { id: sessionUser.id, role: sessionUser.role }
          : null;
        if (!user) {
          if (await isBootstrapMode()) {
            user = { id: 0, role: "leader" };
          } else {
            return Response.json(
              { error: authMsg(lang, "loginRequired") },
              { status: 401 },
            );
          }
        }
        const result = await runAction(Actions, body.action, body.args, lang, user);
        return Response.json(result ?? null);
      } catch (error) {
        return Response.json({ error: errorMessage(error, lang) }, { status: 400 });
      }
    }
    if (req.method === "GET" || req.method === "HEAD") {
      return serveStatic(url.pathname);
    }
    return new Response("Not found", { status: 404 });
  },
});

console.log(`BucketProjManager listening on http://localhost:${server.port}`);
