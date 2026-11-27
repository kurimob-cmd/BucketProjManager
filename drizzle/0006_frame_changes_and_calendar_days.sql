CREATE TABLE pack_frame_changes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES bucket_groups(id),
  old_frame REAL NOT NULL,
  new_frame REAL NOT NULL,
  changed_by_id INTEGER REFERENCES members(id),
  comment TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE calendar_days (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  kind TEXT NOT NULL
);
