-- NULL is private, including all submissions received before this migration.
-- An opt-in is immutable and covers one circuit and the attributed file only.
ALTER TABLE submissions ADD COLUMN share_track TEXT CHECK(
  share_track IS NULL OR (kind='file' AND length(author)>0 AND bytes>0 AND link='')
);
--> statement-breakpoint
ALTER TABLE submissions ADD COLUMN feature_key TEXT;
--> statement-breakpoint
ALTER TABLE submissions ADD COLUMN featured_at INTEGER CHECK(
  featured_at IS NULL OR (share_track IS NOT NULL AND feature_key IS NOT NULL AND reviewed=1)
);
--> statement-breakpoint
CREATE UNIQUE INDEX submissions_feature_key ON submissions(feature_key) WHERE feature_key IS NOT NULL;
--> statement-breakpoint
CREATE INDEX submissions_by_track ON submissions(share_track, featured_at DESC, feature_key)
  WHERE featured_at IS NOT NULL;
