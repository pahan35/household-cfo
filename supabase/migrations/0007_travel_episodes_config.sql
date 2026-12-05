-- Migration: 0007_travel_episodes_config.sql
-- Description: Relational persistence for travel tag exclusions and episode confirmation/dismissal decisions

CREATE TABLE IF NOT EXISTS travel_tag_exclusions (
  tag TEXT PRIMARY KEY,
  category TEXT NOT NULL DEFAULT 'manual' CHECK (category IN ('structural', 'merchant', 'manual')),
  is_built_in BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_travel_tag_exclusions_category
  ON travel_tag_exclusions (category);

CREATE TABLE IF NOT EXISTS travel_episode_decisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  destination_tag TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('confirmed', 'dismissed')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  display_name TEXT,
  dismissed_candidate_tx_ids TEXT[] NOT NULL DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_travel_episode_decisions_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_travel_episode_decisions_dest_dates
  ON travel_episode_decisions (destination_tag, start_date, end_date);

-- Idempotent seed rows for structural (built-in) and legacy merchant (user-removable) exclusions
INSERT INTO travel_tag_exclusions (tag, category, is_built_in)
VALUES
  ('subscription', 'structural', TRUE),
  ('subscriptions', 'structural', TRUE),
  ('sub', 'structural', TRUE),
  ('tax', 'structural', TRUE),
  ('taxes', 'structural', TRUE),
  ('zus', 'structural', TRUE),
  ('vat-7', 'structural', TRUE),
  ('vat', 'structural', TRUE),
  ('ppe', 'structural', TRUE),
  ('salary', 'structural', TRUE),
  ('transfer', 'structural', TRUE),
  ('cash', 'structural', TRUE),
  ('refund', 'structural', TRUE),
  ('wc', 'structural', TRUE),
  ('wolt', 'merchant', FALSE),
  ('myheritage', 'merchant', FALSE),
  ('youtube', 'merchant', FALSE),
  ('storytel', 'merchant', FALSE),
  ('evernote', 'merchant', FALSE),
  ('googledrive', 'merchant', FALSE),
  ('polytopia', 'merchant', FALSE),
  ('nizhelskyi', 'merchant', FALSE),
  ('jetbrains', 'merchant', FALSE),
  ('google', 'merchant', FALSE),
  ('netflix', 'merchant', FALSE),
  ('spotify', 'merchant', FALSE),
  ('apple', 'merchant', FALSE),
  ('icloud', 'merchant', FALSE)
ON CONFLICT (tag) DO NOTHING;
