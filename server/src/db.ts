// Standalone database module: opens the SQLite file with bun:sqlite,
// wires it up through drizzle-orm, and applies the migrations in
// ../../drizzle at import time (i.e. once, at server startup).
//
// The database path comes from DATABASE_PATH and defaults to
// ./data/app.db (relative to the process working directory).

import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { migrate } from "drizzle-orm/bun-sqlite/migrator";
import { mkdirSync } from "node:fs";
import path from "node:path";
import * as schema from "./schema";

const dbPath = process.env.DATABASE_PATH ?? "./data/app.db";
mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });

const sqlite = new Database(dbPath, { create: true });
sqlite.exec("PRAGMA journal_mode = WAL;");

export const db = drizzle(sqlite, { schema });

migrate(db, {
  migrationsFolder: path.join(import.meta.dir, "..", "..", "drizzle"),
});
