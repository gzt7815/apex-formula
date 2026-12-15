ALTER TABLE laps ADD COLUMN compound TEXT
  CHECK (compound IS NULL OR compound IN ('soft', 'medium', 'hard'));
