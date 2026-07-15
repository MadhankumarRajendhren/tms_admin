-- ================================================================
-- TMS Constructions — Supabase database schema
-- Run this once in: Supabase Dashboard → SQL Editor → New query
-- ================================================================

-- 1. Create the projects table
CREATE TABLE IF NOT EXISTS projects (
  id              UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  title           TEXT        NOT NULL,
  category        TEXT,
  location        TEXT,
  description     TEXT,
  status          TEXT        DEFAULT 'Ongoing' CHECK (status IN ('Ongoing','Completed')),
  client_name     TEXT,
  completion_date DATE,
  featured        BOOLEAN     DEFAULT false,
  images          TEXT[]      DEFAULT '{}',
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- 2. Enable Row Level Security
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

-- 3. Public: anyone can read projects (for the public website)
CREATE POLICY "Public can read projects"
  ON projects FOR SELECT
  USING (true);

-- 4. Authenticated admins can insert/update/delete
CREATE POLICY "Admins can write projects"
  ON projects FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

-- 5. Helpful index for common query patterns
CREATE INDEX IF NOT EXISTS idx_projects_status   ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_featured ON projects(featured);
CREATE INDEX IF NOT EXISTS idx_projects_created  ON projects(created_at DESC);
