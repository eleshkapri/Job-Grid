-- ============================================================================
-- Job Grid — PostgreSQL + pgvector Production Parity Schema
-- Mirrors Backend/src/config/schema.sql (SQLite WAL) for cloud/managed deployments.
-- Requires PostgreSQL 15+ (pgvector optional for vector_chunks.embedding).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;
-- Enable pgvector when available (e.g. pgvector/pgvector:pg16, AWS RDS/Aurora Postgres):
-- CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS profiles (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  phone TEXT,
  location TEXT,
  preferred_location TEXT,
  remote_only BOOLEAN NOT NULL DEFAULT FALSE,
  headline TEXT,
  summary TEXT,
  skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  experience JSONB NOT NULL DEFAULT '[]'::jsonb,
  education JSONB NOT NULL DEFAULT '[]'::jsonb,
  resume_path TEXT,
  resume_original_name TEXT,
  resume_mime TEXT,
  linkedin_url TEXT,
  portfolio_url TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  job_title TEXT NOT NULL,
  company TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'Manual',
  source_url TEXT,
  status TEXT NOT NULL DEFAULT 'applied' CHECK (status IN ('applied', 'reviewing', 'interview', 'offer', 'rejected')),
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT
);

CREATE TABLE IF NOT EXISTS token_blacklist (
  id BIGSERIAL PRIMARY KEY,
  token_digest TEXT UNIQUE NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS security_events (
  id BIGSERIAL PRIMARY KEY,
  category TEXT NOT NULL,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  ip_hash TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ats_reports (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  company TEXT,
  job_url TEXT,
  job_description TEXT NOT NULL,
  self_description TEXT,
  used_resume_name TEXT,
  match_score INTEGER NOT NULL CHECK (match_score >= 0 AND match_score <= 100),
  matched_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
  skill_gaps JSONB NOT NULL DEFAULT '[]'::jsonb,
  technical_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  behavioral_questions JSONB NOT NULL DEFAULT '[]'::jsonb,
  preparation_plan JSONB NOT NULL DEFAULT '[]'::jsonb,
  ats_checklist JSONB NOT NULL DEFAULT '[]'::jsonb,
  cold_emails JSONB NOT NULL DEFAULT '{}'::jsonb,
  tailored_pitch TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS idempotency_keys (
  id BIGSERIAL PRIMARY KEY,
  key_hash TEXT UNIQUE NOT NULL,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  method TEXT NOT NULL,
  path TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  response_json JSONB NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vector_chunks (
  id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type TEXT NOT NULL CHECK (source_type IN ('resume', 'profile', 'job', 'ats_report')),
  source_id TEXT,
  title TEXT,
  content TEXT NOT NULL,
  embedding_json JSONB NOT NULL,
  dimensions INTEGER NOT NULL DEFAULT 256,
  -- Uncomment when pgvector extension is enabled:
  -- embedding vector(256),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_applications_user_date ON applications (user_id, applied_at DESC);
CREATE INDEX IF NOT EXISTS idx_applications_user_status ON applications (user_id, status);
CREATE INDEX IF NOT EXISTS idx_token_blacklist_expires ON token_blacklist (expires_at);
CREATE INDEX IF NOT EXISTS idx_security_events_category ON security_events (category, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ats_reports_user_date ON ats_reports (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_idempotency_expires ON idempotency_keys (expires_at);
CREATE INDEX IF NOT EXISTS idx_vector_chunks_user_source ON vector_chunks (user_id, source_type);
-- Optional HNSW index for pgvector:
-- CREATE INDEX IF NOT EXISTS idx_vector_chunks_hnsw ON vector_chunks USING hnsw (embedding vector_cosine_ops);
