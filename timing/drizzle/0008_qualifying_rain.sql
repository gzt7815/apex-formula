-- Keep the venue probabilities intact while the grid is dry-only.
ALTER TABLE qualifying_climate ADD COLUMN rain_enabled INTEGER NOT NULL DEFAULT 1;
