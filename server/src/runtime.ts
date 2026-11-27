// Minimal local replacement for the action plumbing that used to come
// from @hatch/space-sdk: defineAction registers an action name, its zod
// request schema and its handler; runAction validates an incoming
// {action, args} pair against the schema and invokes the handler.
//
// The context handed to handlers exposes the drizzle database
// (ctx.db<typeof schema>()) and invalidateQueries(), which is a no-op
// in the standalone build — the client invalidates its own react-query
// cache after every mutation, exactly as it did before.

import type { BunSQLiteDatabase } from "drizzle-orm/bun-sqlite";
import { z } from "zod";
import { db } from "./db";

/** UI language chosen on the client; used to localize error messages. */
export type Lang = "ja" | "en";

export interface ActionContext {
  db<TSchema extends Record<string, unknown>>(): BunSQLiteDatabase<TSchema>;
  invalidateQueries(): void;
  lang: Lang;
}

const context: ActionContext = {
  db: (() => db) as unknown as ActionContext["db"],
  invalidateQueries: () => {},
  lang: "ja",
};

export interface ActionDef<Req extends z.ZodType = z.ZodType, Res = unknown> {
  description?: string;
  request: Req;
  response?: z.ZodType;
  handler: (ctx: ActionContext, args: z.infer<Req>) => Promise<Res>;
}

export function defineAction<Req extends z.ZodType, Res>(
  def: ActionDef<Req, Res>,
): ActionDef<Req, Res> {
  return def;
}

export type ActionsModule = Record<string, ActionDef<any, any>>;

export async function runAction(
  actions: ActionsModule,
  name: string,
  args: unknown,
  lang: Lang = "ja",
): Promise<unknown> {
  const def = actions[name];
  if (!def) {
    throw new Error(`Unknown action: ${name}`);
  }
  const parsed = def.request.parse(args ?? {});
  return def.handler({ ...context, lang }, parsed);
}

// The two custom zod messages defined in actions.ts, in English. Zod's
// own default messages are already English, so they pass through as-is.
const ZOD_MESSAGE_EN: Record<string, string> = {
  "0.5バケット刻みで入力してください": "Enter a value in 0.5-bucket steps",
  "日付は YYYY-MM-DD 形式です": "Date must be in YYYY-MM-DD format",
};

/** Formats a caught error into a user-facing message for the client. */
export function errorMessage(error: unknown, lang: Lang = "ja"): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .map((issue) => {
        const message =
          lang === "en" ? (ZOD_MESSAGE_EN[issue.message] ?? issue.message) : issue.message;
        return issue.path.length > 0 ? `${issue.path.join(".")}: ${message}` : message;
      })
      .join(" / ");
  }
  if (error instanceof Error) return error.message;
  return String(error);
}
