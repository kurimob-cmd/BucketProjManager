// Data export / import (backup & restore), kept separate from the
// /actions RPC like auth.ts. Both endpoints require a logged-in leader.
//
// - GET /export returns every domain table as one JSON document
//   (attachment download). Password hashes are never included and the
//   sessions table is not exported, so the file is safe to keep as a
//   backup.
// - POST /import replaces ALL data (sessions included) with the
//   contents of such a document, in a single transaction, keeping the
//   exported row ids. Because password hashes are not part of the
//   format, every member ends up without a password after a restore;
//   the app then falls back to the initial-setup window (see auth.ts)
//   until a leader sets passwords again.

import { getTableColumns } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { authMsg, getSessionUser } from "./auth";
import { db } from "./db";
import type { Lang } from "./runtime";
import * as schema from "./schema";

const EXPORT_APP = "bucket-proj-manager";
const EXPORT_VERSION = 1;
export const EXPORT_FILENAME = "bucket-proj-manager-export.json";

const DT_ERR = {
  leaderOnly: {
    ja: "この操作はリーダーのみ可能です",
    en: "This operation is for leaders only",
  },
  invalidFormat: {
    ja: "ファイルの形式が正しくありません",
    en: "The file format is invalid",
  },
} as const;

type DtErrKey = keyof typeof DT_ERR;

function dtMsg(lang: Lang, key: DtErrKey): string {
  return DT_ERR[key][lang];
}

function langOf(value: unknown): Lang {
  return value === "en" ? "en" : "ja";
}

/** Domain tables in parent-first (insert) order, keyed by export name. */
const DOMAIN_TABLES: Array<{ key: string; table: SQLiteTable }> = [
  { key: "projects", table: schema.projects },
  { key: "members", table: schema.members },
  { key: "bucketGroups", table: schema.bucketGroups },
  { key: "tasks", table: schema.tasks },
  { key: "dayBuckets", table: schema.dayBuckets },
  { key: "uncertainWorks", table: schema.uncertainWorks },
  // Added with LOE graduation; older export files simply lack this
  // key and import as an empty history (see parseImport).
  { key: "uncertainEvents", table: schema.uncertainEvents },
  { key: "approvalRequests", table: schema.approvalRequests },
  { key: "approvalRounds", table: schema.approvalRounds },
  { key: "packFrameChanges", table: schema.packFrameChanges },
  // Added with rework recording; older export files simply lack this
  // key and import as no rework history (see parseImport). New columns
  // on existing tables (skills, reasonKind, ...) are likewise absent
  // in old files and import as null.
  { key: "reworkRecords", table: schema.reworkRecords },
  { key: "calendarDays", table: schema.calendarDays },
];

/** Child-first delete order for a full wipe (sessions included). */
const DELETE_ORDER: SQLiteTable[] = [
  schema.sessions,
  schema.approvalRounds,
  schema.packFrameChanges,
  schema.reworkRecords,
  schema.approvalRequests,
  schema.uncertainEvents,
  schema.uncertainWorks,
  schema.tasks,
  schema.dayBuckets,
  schema.bucketGroups,
  schema.calendarDays,
  schema.projects,
  schema.members,
];

/** Columns never written from an import file (defense in depth: the
 *  export format has no password hashes, and a hand-crafted file must
 *  not be able to smuggle one in either). */
const SKIP_ON_IMPORT: Record<string, ReadonlySet<string>> = {
  members: new Set(["passwordHash"]),
};

async function readAll(table: SQLiteTable): Promise<Array<Record<string, unknown>>> {
  const rows = await db.select().from(table);
  return rows as unknown as Array<Record<string, unknown>>;
}

/** Converts one selected row to its export shape: Dates become ISO
 *  strings, everything else passes through. */
function toExportRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key] = value instanceof Date ? value.toISOString() : value;
  }
  return out;
}

async function buildExport(): Promise<Record<string, unknown>> {
  const data: Record<string, unknown> = {};
  for (const { key, table } of DOMAIN_TABLES) {
    if (key === "members") {
      // Explicit column list: the password hash must never leave the
      // server, not even in a backup file.
      const rows = await db
        .select({
          id: schema.members.id,
          name: schema.members.name,
          role: schema.members.role,
          skills: schema.members.skills,
          createdAt: schema.members.createdAt,
        })
        .from(schema.members)
        .orderBy(schema.members.id);
      data[key] = rows.map((r) => toExportRow(r as unknown as Record<string, unknown>));
    } else {
      data[key] = (await readAll(table)).map(toExportRow);
    }
  }
  return {
    app: EXPORT_APP,
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    data,
  };
}

/** Picks the known columns out of one imported row, converting ISO
 *  strings back to Dates for timestamp columns. Returns null when the
 *  row is not a plain object or a timestamp cannot be parsed. */
function sanitizeRow(
  key: string,
  table: SQLiteTable,
  row: unknown,
): Record<string, unknown> | null {
  if (row == null || typeof row !== "object" || Array.isArray(row)) return null;
  const input = row as Record<string, unknown>;
  const skip = SKIP_ON_IMPORT[key];
  const out: Record<string, unknown> = {};
  for (const [prop, column] of Object.entries(getTableColumns(table))) {
    if (skip?.has(prop)) continue;
    if (!(prop in input)) continue;
    let value = input[prop];
    if (value != null && (column as { dataType?: string }).dataType === "date") {
      const date = new Date(value as string | number);
      if (Number.isNaN(date.getTime())) return null;
      value = date;
    }
    out[prop] = value;
  }
  return out;
}

type ImportData = Map<string, Array<Record<string, unknown>>>;

/** Validates the parsed request body and prepares sanitized rows per
 *  table. Returns null when the format is not an export document. */
function parseImport(body: unknown): ImportData | null {
  if (body == null || typeof body !== "object" || Array.isArray(body)) return null;
  const doc = body as { app?: unknown; version?: unknown; data?: unknown };
  if (doc.app !== EXPORT_APP || doc.version !== EXPORT_VERSION) return null;
  if (doc.data == null || typeof doc.data !== "object" || Array.isArray(doc.data)) {
    return null;
  }
  const data = doc.data as Record<string, unknown>;
  const out: ImportData = new Map();
  for (const { key, table } of DOMAIN_TABLES) {
    const raw = data[key];
    if (raw === undefined) {
      out.set(key, []);
      continue;
    }
    if (!Array.isArray(raw)) return null;
    const rows: Array<Record<string, unknown>> = [];
    for (const row of raw) {
      const clean = sanitizeRow(key, table, row);
      if (clean == null) return null;
      rows.push(clean);
    }
    out.set(key, rows);
  }
  return out;
}

/** Handles GET /export and POST /import. Callers route by pathname. */
export async function handleDataTransferRequest(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const isExport = url.pathname === "/export";

  if (isExport && req.method !== "GET") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }
  if (!isExport && req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  // The import body carries `lang` (read after parsing); for export and
  // for the auth failures below, the query parameter is the fallback.
  let lang: Lang = langOf(url.searchParams.get("lang"));

  const user = await getSessionUser(req);
  if (!user) {
    return Response.json({ error: authMsg(lang, "loginRequired") }, { status: 401 });
  }
  if (user.role !== "leader") {
    return Response.json({ error: dtMsg(lang, "leaderOnly") }, { status: 403 });
  }

  if (isExport) {
    const payload = await buildExport();
    return new Response(JSON.stringify(payload, null, 2), {
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="${EXPORT_FILENAME}"`,
      },
    });
  }

  // POST /import
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: dtMsg(lang, "invalidFormat") }, { status: 400 });
  }
  lang = langOf((body as { lang?: unknown } | null)?.lang ?? url.searchParams.get("lang"));
  const data = parseImport(body);
  if (data == null) {
    return Response.json({ error: dtMsg(lang, "invalidFormat") }, { status: 400 });
  }

  try {
    await db.transaction(async (tx) => {
      for (const table of DELETE_ORDER) {
        await tx.delete(table);
      }
      for (const { key, table } of DOMAIN_TABLES) {
        const rows = data.get(key) ?? [];
        if (rows.length > 0) {
          await tx.insert(table).values(rows as never);
        }
      }
    });
  } catch {
    return Response.json({ error: dtMsg(lang, "invalidFormat") }, { status: 400 });
  }
  return Response.json({ ok: true });
}
