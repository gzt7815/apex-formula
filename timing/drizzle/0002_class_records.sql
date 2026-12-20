CREATE TABLE records (
  course TEXT NOT NULL,
  driver TEXT NOT NULL,
  model TEXT NOT NULL,
  part INTEGER NOT NULL CHECK(part BETWEEN 0 AND 3),
  name TEXT NOT NULL,
  ms INTEGER NOT NULL CHECK(ms > 0),
  lap_ms INTEGER NOT NULL CHECK(lap_ms >= ms),
  compound TEXT CHECK(compound IS NULL OR compound IN ('soft','medium','hard')),
  achieved INTEGER NOT NULL,
  PRIMARY KEY (course, driver, model, part)
);
--> statement-breakpoint
CREATE INDEX records_by_board ON records(course, part, ms, achieved, driver);
--> statement-breakpoint
CREATE INDEX records_by_model ON records(course, model, part, ms, achieved, driver);
