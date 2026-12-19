ALTER TABLE uncertain_works ADD COLUMN finding TEXT;
--> statement-breakpoint
ALTER TABLE uncertain_works ADD COLUMN converted_task_id INTEGER;
--> statement-breakpoint
ALTER TABLE uncertain_works ADD COLUMN returned_budget REAL;
--> statement-breakpoint
CREATE TABLE uncertain_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  uncertain_id INTEGER NOT NULL REFERENCES uncertain_works(id),
  kind TEXT NOT NULL,
  amount REAL,
  budget_after REAL,
  finding TEXT,
  converted_task_id INTEGER,
  actor_id INTEGER REFERENCES members(id),
  created_at INTEGER NOT NULL
);
