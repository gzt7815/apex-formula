-- Play credentials have no relationship to administrator identity.
-- Every issuance has a new grant ID, including reinstated addresses.
CREATE TABLE lab_players (
  grant_id TEXT PRIMARY KEY,
  realm TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('email','code')),
  lookup TEXT NOT NULL,
  label TEXT NOT NULL,
  suffix TEXT NOT NULL,
  created INTEGER NOT NULL,
  used INTEGER,
  expires INTEGER,
  UNIQUE(realm,kind,lookup)
);
--> statement-breakpoint
CREATE INDEX lab_access_owner ON lab_access(owner);
--> statement-breakpoint
CREATE INDEX lab_players_expiry ON lab_players(expires) WHERE expires IS NOT NULL;
--> statement-breakpoint
CREATE TABLE lab_attempts (
  bucket TEXT PRIMARY KEY,
  failures INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX lab_attempts_expiry ON lab_attempts(expires);
