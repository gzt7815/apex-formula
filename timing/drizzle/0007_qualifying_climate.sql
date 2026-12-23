-- One compare-and-swap row for an atomic change across any number of venues.
-- Only administrator overrides live here. Defaults follow the game calendar.
CREATE TABLE qualifying_climate (
  id INTEGER PRIMARY KEY CHECK (id=1),
  revision INTEGER NOT NULL DEFAULT 0,
  overrides TEXT NOT NULL DEFAULT '{}'
);
--> statement-breakpoint
INSERT INTO qualifying_climate (id) VALUES (1);
