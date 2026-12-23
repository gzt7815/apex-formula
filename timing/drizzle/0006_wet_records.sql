-- Keep the original dry records, legacy laps and event tables untouched.
-- Each condition keeps its own best so a damp lap cannot erase a heavy one.
CREATE TABLE wet_records (
  course TEXT NOT NULL,
  weather TEXT NOT NULL CHECK(weather IN ('damp','light','heavy')),
  driver TEXT NOT NULL,
  model TEXT NOT NULL,
  part INTEGER NOT NULL CHECK(part BETWEEN 0 AND 3),
  name TEXT NOT NULL,
  ms INTEGER NOT NULL CHECK(ms > 0),
  lap_ms INTEGER NOT NULL CHECK(lap_ms >= ms),
  compound TEXT NOT NULL CHECK(
    (weather='heavy' AND compound='wet') OR
    (weather IN ('damp','light') AND compound='inter')
  ),
  achieved INTEGER NOT NULL,
  PRIMARY KEY (course,weather,driver,model,part)
);
--> statement-breakpoint
CREATE INDEX wet_by_board ON wet_records(course,part,ms,achieved,driver);
--> statement-breakpoint
CREATE INDEX wet_by_model ON wet_records(course,model,part,ms,achieved,driver);
