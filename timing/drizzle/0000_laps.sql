CREATE TABLE starts (
  ticket TEXT PRIMARY KEY,
  course TEXT NOT NULL,
  driver TEXT NOT NULL,
  opened INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX start_time ON starts(opened);
--> statement-breakpoint
CREATE TABLE laps (
  course TEXT NOT NULL,
  driver TEXT NOT NULL,
  name TEXT NOT NULL,
  ms INTEGER NOT NULL CHECK(ms > 0),
  achieved INTEGER NOT NULL,
  PRIMARY KEY(course, driver)
);
--> statement-breakpoint
CREATE INDEX best_times ON laps(course, ms, achieved, driver);
