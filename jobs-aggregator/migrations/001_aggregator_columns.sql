-- EngineerPrep India — Jobs Aggregator: Migration 001
-- Apply to LOCAL database only. Do NOT run on Neon until explicitly approved.
-- Run: psql postgresql://postgres:Arun%40018@127.0.0.1:5432/engineerprep_db -f 001_aggregator_columns.sql

ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS source VARCHAR(60) NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN IF NOT EXISTS source_job_id VARCHAR(300),
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS experience_category VARCHAR(60) DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS experience_text VARCHAR(300),
  ADD COLUMN IF NOT EXISTS short_description TEXT,
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(60) NOT NULL DEFAULT 'PENDING_VALIDATION',
  ADD COLUMN IF NOT EXISTS discovered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS is_aggregated BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS job_category VARCHAR(80),
  ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS dedup_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS opportunities_source_idx ON opportunities(source);
CREATE INDEX IF NOT EXISTS opportunities_is_aggregated_idx ON opportunities(is_aggregated);
CREATE INDEX IF NOT EXISTS opportunities_verification_status_idx ON opportunities(verification_status);
CREATE INDEX IF NOT EXISTS opportunities_dedup_hash_idx ON opportunities(dedup_hash);
CREATE INDEX IF NOT EXISTS opportunities_experience_category_idx ON opportunities(experience_category);
