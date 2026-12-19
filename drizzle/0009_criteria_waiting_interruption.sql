ALTER TABLE bucket_groups ADD COLUMN acceptance_criteria TEXT;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN completion_criteria TEXT;
--> statement-breakpoint
ALTER TABLE approval_requests ADD COLUMN completion_criteria TEXT;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN waiting_for TEXT;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN waiting_since TEXT;
--> statement-breakpoint
ALTER TABLE tasks ADD COLUMN interruption INTEGER NOT NULL DEFAULT 0;
