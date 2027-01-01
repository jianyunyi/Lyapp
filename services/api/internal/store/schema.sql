CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS destinations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  country_name TEXT NOT NULL,
  budget_currency CHAR(3),
  budget_min_minor BIGINT,
  budget_max_minor BIGINT,
  budget_is_estimate BOOLEAN NOT NULL DEFAULT TRUE,
  recommendation_reason TEXT,
  source_type TEXT NOT NULL,
  source_url TEXT,
  captured_at TIMESTAMPTZ NOT NULL,
  freshness_status TEXT NOT NULL,
  provider_attribution TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS pois (
  id TEXT PRIMARY KEY,
  destination_id TEXT NOT NULL REFERENCES destinations(id),
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  coordinates GEOGRAPHY(Point, 4326) NOT NULL,
  source_type TEXT NOT NULL,
  source_url TEXT,
  captured_at TIMESTAMPTZ NOT NULL,
  freshness_status TEXT NOT NULL,
  provider_attribution TEXT NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS pois_coordinates_gist ON pois USING GIST (coordinates);
CREATE INDEX IF NOT EXISTS pois_destination_id_idx ON pois (destination_id);

CREATE TABLE IF NOT EXISTS favorite_pois (
  owner_id TEXT NOT NULL,
  poi_id TEXT NOT NULL REFERENCES pois(id) ON DELETE CASCADE,
  PRIMARY KEY (owner_id, poi_id)
);

CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  destination_id TEXT NOT NULL REFERENCES destinations(id),
  title TEXT NOT NULL,
  duration_days INTEGER NOT NULL DEFAULT 1 CHECK (duration_days BETWEEN 1 AND 14),
  version INTEGER NOT NULL DEFAULT 1,
  member_count INTEGER NOT NULL CHECK (member_count > 0),
  currency CHAR(3) NOT NULL,
  budget_total_minor BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_items (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  day_index INTEGER NOT NULL CHECK (day_index > 0),
  poi_id TEXT NOT NULL REFERENCES pois(id),
  planned_start TIME,
  planned_end TIME,
  transport_mode TEXT,
  note TEXT,
  position INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE destinations ADD COLUMN IF NOT EXISTS provider_attribution TEXT NOT NULL DEFAULT '';
ALTER TABLE pois ADD COLUMN IF NOT EXISTS provider_attribution TEXT NOT NULL DEFAULT '';
ALTER TABLE trip_items ADD COLUMN IF NOT EXISTS position INTEGER NOT NULL DEFAULT 0;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS duration_days INTEGER NOT NULL DEFAULT 1 CHECK (duration_days BETWEEN 1 AND 14);
-- Existing trips have no verified owner. Keep them private until explicitly assigned.
ALTER TABLE trips ADD COLUMN IF NOT EXISTS owner_id TEXT;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS budget_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE trips ADD COLUMN IF NOT EXISTS budget_expenses JSONB NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX IF NOT EXISTS trips_owner_updated_idx ON trips (owner_id, updated_at DESC, id);
CREATE INDEX IF NOT EXISTS trip_items_trip_position_idx ON trip_items (trip_id, position);
