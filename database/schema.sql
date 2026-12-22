-- ============================================================================
-- BharatAR — Production PostgreSQL / Supabase Reference Relational Schema
-- Covers all 10 Indian Architectural Typologies across 28 States & 8 UTs
-- ============================================================================

CREATE TYPE monument_category AS ENUM (
  'temples',
  'forts',
  'palaces',
  'buddhist-jain',
  'rock-cut-caves',
  'tombs',
  'stepwells',
  'worship',
  'colonial-modernist',
  'archaeological'
);

CREATE TYPE protection_status AS ENUM (
  'UNESCO World Heritage',
  'ASI Centrally Protected',
  'State Protected',
  'INTACH / Local'
);

CREATE TABLE monuments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  alternate_names TEXT[] DEFAULT '{}',
  category monument_category NOT NULL,
  architectural_style TEXT NOT NULL,
  dynasty_or_period TEXT NOT NULL,
  built_year TEXT NOT NULL,
  state_or_ut TEXT NOT NULL,
  district TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  nearest_airport TEXT,
  nearest_railway TEXT,
  protection_status protection_status NOT NULL,
  unesco_year INTEGER,
  history_summary TEXT NOT NULL,
  intangible_heritage TEXT NOT NULL,
  conservation_status TEXT NOT NULL,
  entry_fee_indian_cashless TEXT NOT NULL,
  entry_fee_indian_cash TEXT NOT NULL,
  entry_fee_foreign_cashless TEXT NOT NULL,
  entry_fee_foreign_cash TEXT NOT NULL,
  free_entry_rules TEXT NOT NULL,
  timings TEXT NOT NULL,
  closed_on TEXT NOT NULL,
  best_season TEXT NOT NULL,
  crowd_level TEXT NOT NULL,
  etiquette_and_rules TEXT NOT NULL,
  wheelchair_accessible BOOLEAN DEFAULT FALSE,
  accessibility_notes TEXT NOT NULL,
  official_ticket_url TEXT NOT NULL,
  preset_3d_model_id TEXT NOT NULL DEFAULT 'custom',
  glb_model_url TEXT,
  translations JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE monument_hotspots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  monument_id UUID NOT NULL REFERENCES monuments(id) ON DELETE CASCADE,
  anchor_key TEXT NOT NULL,
  pos_x DOUBLE PRECISION NOT NULL,
  pos_y DOUBLE PRECISION NOT NULL,
  pos_z DOUBLE PRECISION NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE contributions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_uid TEXT NOT NULL,
  name TEXT NOT NULL,
  state_or_ut TEXT NOT NULL,
  category monument_category NOT NULL,
  built_year TEXT,
  description TEXT NOT NULL,
  glb_model_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE app_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  author_uid TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  fps INTEGER NOT NULL,
  load_time_ms INTEGER NOT NULL,
  visitor_profile TEXT NOT NULL CHECK (visitor_profile IN ('indian', 'international')),
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_monuments_state ON monuments(state_or_ut);
CREATE INDEX idx_monuments_category ON monuments(category);
CREATE INDEX idx_monuments_protection ON monuments(protection_status);
CREATE INDEX idx_monuments_wheelchair ON monuments(wheelchair_accessible);
CREATE INDEX idx_monuments_unesco ON monuments(unesco_year) WHERE unesco_year IS NOT NULL;
