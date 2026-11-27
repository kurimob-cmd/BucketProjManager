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

export interface ActionContext {
  db<TSchema extends Record<string, unknown>>(): BunSQLiteDatabase<TSchema>;
  invalidateQueries(): void;
}

const context: ActionContext = {
  db: (() => db) as unknown as ActionContext["db"],
  invalidateQueries: () => {},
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
): Promise<unknown> {
  const def = actions[name];
  if (!def) {
    throw new Error(`Unknown action: ${name}`);
  }
  const parsed = def.request.parse(args ?? {});
  return def.handler(context, parsed);
}

/** Formats a caught error into a user-facing message for the client. */
export function errorMessage(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .map((issue) =>
        issue.path.length > 0
          ? `${issue.path.join(".")}: ${issue.message}`
          : issue.message,
      )
      .join(" / ");
  }
  if (error instanceof Error) return error.message;
  return String(error);
}
