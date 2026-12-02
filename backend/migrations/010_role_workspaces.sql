-- Role-specific workspaces for Placement Officer, Mentor and Super Admin.
-- The five account roles already exist; this migration adds the tables the
-- officer, mentor and administrator consoles need, plus the links between an
-- officer's institution, a mentor's mentees and the platform settings.

-- ---------------------------------------------------------------------------
-- Placement Officer scope
-- ---------------------------------------------------------------------------

-- An officer administers one or more institutions. A user may hold the
-- placement_officer role but see nothing until they are given a scope here.
CREATE TABLE IF NOT EXISTS institution_officers (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  granted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, institution_id)
);

CREATE INDEX IF NOT EXISTS institution_officers_institution_idx
  ON institution_officers(institution_id, user_id);

-- Placement drives link a recruiter's job to the students an officer makes
-- eligible. Drives give officers their own eligibility gate on top of the job's
-- own criteria, plus a lifecycle the officer controls.
CREATE TABLE IF NOT EXISTS placement_drives (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'open', 'closed')),
  -- Extra officer-level gate; a candidate must satisfy both the job's own
  -- criteria and these to be shown as eligible for the drive.
  minimum_cgpa numeric(4, 2) CHECK (minimum_cgpa IS NULL OR (minimum_cgpa >= 0 AND minimum_cgpa <= 10)),
  eligible_branches text[] NOT NULL DEFAULT '{}',
  graduation_years integer[] NOT NULL DEFAULT '{}',
  opens_at timestamptz,
  closes_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, job_id)
);

CREATE INDEX IF NOT EXISTS placement_drives_institution_idx
  ON placement_drives(institution_id, status, created_at DESC);

-- ---------------------------------------------------------------------------
-- Mentor scope
-- ---------------------------------------------------------------------------

-- A mentor reviews an explicitly assigned set of mentees. This is the only
-- source of truth for "can this mentor see this candidate"; nothing is inferred
-- from institution or batch membership.
CREATE TABLE IF NOT EXISTS mentor_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  focus text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mentor_id, candidate_id)
);

CREATE INDEX IF NOT EXISTS mentor_assignments_mentor_idx
  ON mentor_assignments(mentor_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS mentor_assignments_candidate_idx
  ON mentor_assignments(candidate_id);

-- Manual resume review notes. `decision` is a human judgement that is stored
-- alongside (never replaces) the automated resume analysis.
CREATE TABLE IF NOT EXISTS resume_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  resume_id uuid REFERENCES resumes(id) ON DELETE SET NULL,
  decision text NOT NULL CHECK (decision IN ('approved', 'needs_work', 'flagged')),
  summary text NOT NULL DEFAULT '',
  comments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS resume_reviews_candidate_idx
  ON resume_reviews(candidate_id, created_at DESC);

CREATE INDEX IF NOT EXISTS resume_reviews_mentor_idx
  ON resume_reviews(mentor_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Super Admin scope
-- ---------------------------------------------------------------------------

-- Typed platform settings. Values are JSON so one table can hold numbers,
-- booleans, strings and structured objects (scoring weights, thresholds).
CREATE TABLE IF NOT EXISTS platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  description text NOT NULL DEFAULT '',
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One row per sign-in event, used by the admin dashboard for activity metrics.
-- Separate from audit_logs (which records privileged mutations) because access
-- events are high volume and queried differently.
CREATE TABLE IF NOT EXISTS user_access_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('login', 'refresh', 'logout')),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_access_events_user_idx
  ON user_access_events(user_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS user_access_events_occurred_idx
  ON user_access_events(occurred_at DESC);
