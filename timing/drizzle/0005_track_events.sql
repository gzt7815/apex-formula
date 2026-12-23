CREATE TABLE track_events (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  detail TEXT NOT NULL,
  track TEXT NOT NULL,
  model TEXT NOT NULL,
  opens INTEGER NOT NULL,
  closes INTEGER NOT NULL CHECK(closes > opens),
  revision INTEGER NOT NULL DEFAULT 1,
  cancelled INTEGER NOT NULL DEFAULT 0 CHECK(cancelled IN (0,1))
);
--> statement-breakpoint
CREATE INDEX track_events_by_finish ON track_events(cancelled, closes, track);
