-- Expiring grants and isolated private state never join public timing tables.
CREATE TABLE lab_access (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  proof TEXT NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX lab_expiry ON lab_access(expires);
--> statement-breakpoint
CREATE TABLE lab_state (
  scope TEXT NOT NULL,
  owner TEXT NOT NULL,
  revision INTEGER NOT NULL,
  value TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY (scope,owner)
);
--> statement-breakpoint
CREATE INDEX lab_state_expiry ON lab_state(expires);
