-- An optional group invitation is still one revocable grant.
-- Multiple browsers use separate player keys within it.
ALTER TABLE lab_players ADD COLUMN shared INTEGER NOT NULL DEFAULT 0 CHECK(shared IN (0,1));
--> statement-breakpoint
ALTER TABLE lab_access ADD COLUMN player_key TEXT;
