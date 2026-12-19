ALTER TABLE members ADD COLUMN skills TEXT;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN required_skills TEXT;
--> statement-breakpoint
ALTER TABLE approval_requests ADD COLUMN required_skills TEXT;
--> statement-breakpoint
ALTER TABLE pack_frame_changes ADD COLUMN reason_kind TEXT;
--> statement-breakpoint
CREATE TABLE rework_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id),
  project_id INTEGER NOT NULL REFERENCES projects(id),
  group_id INTEGER REFERENCES bucket_groups(id),
  reason TEXT NOT NULL,
  actual REAL NOT NULL,
  date TEXT NOT NULL,
  member_id INTEGER REFERENCES members(id),
  created_at INTEGER NOT NULL
);
