CREATE TABLE submissions (
  id TEXT PRIMARY KEY NOT NULL,
  receipt_hash TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK (kind IN ('feedback', 'file', 'link')),
  author TEXT NOT NULL,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  link TEXT NOT NULL,
  version TEXT NOT NULL,
  context TEXT NOT NULL,
  mime TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  created INTEGER NOT NULL,
  ready INTEGER NOT NULL DEFAULT 0,
  reviewed INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX submissions_queue ON submissions (ready, created);
--> statement-breakpoint
CREATE TABLE submission_limits (
  period TEXT NOT NULL,
  count INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (period)
);
--> statement-breakpoint
CREATE INDEX submission_limits_expiry ON submission_limits (expires);
