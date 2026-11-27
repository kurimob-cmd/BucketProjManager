CREATE TABLE approval_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  request_id INTEGER NOT NULL REFERENCES approval_requests(id),
  round INTEGER NOT NULL,
  comment TEXT,
  submitted_by_id INTEGER REFERENCES members(id),
  submitted_at INTEGER NOT NULL,
  decision TEXT,
  decision_comment TEXT,
  decided_by_id INTEGER REFERENCES members(id),
  decided_at INTEGER
);
