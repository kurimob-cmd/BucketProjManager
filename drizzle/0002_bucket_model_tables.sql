DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE bucket_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL,
  frame REAL NOT NULL,
  due_date TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  group_id INTEGER REFERENCES bucket_groups(id),
  title TEXT NOT NULL,
  volume TEXT NOT NULL,
  difficulty TEXT NOT NULL,
  pre_estimate REAL,
  re_estimate REAL,
  actual REAL,
  status TEXT NOT NULL DEFAULT 'pool',
  assignee_id INTEGER REFERENCES members(id),
  planned_date TEXT,
  completed_date TEXT,
  priority INTEGER NOT NULL DEFAULT 100,
  parent_task_id INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE day_buckets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members(id),
  date TEXT NOT NULL,
  capacity REAL NOT NULL DEFAULT 1
);
--> statement-breakpoint
CREATE TABLE uncertain_works (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  group_id INTEGER REFERENCES bucket_groups(id),
  title TEXT NOT NULL,
  budget REAL NOT NULL,
  consumed REAL NOT NULL DEFAULT 0,
  assignee_id INTEGER REFERENCES members(id),
  status TEXT NOT NULL DEFAULT 'active',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE approval_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  project_id INTEGER NOT NULL REFERENCES projects(id),
  group_id INTEGER REFERENCES bucket_groups(id),
  title TEXT NOT NULL,
  volume TEXT,
  difficulty TEXT,
  buckets REAL,
  requested_by_id INTEGER REFERENCES members(id),
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
