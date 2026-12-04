-- 014_product_upgrade.sql
--
-- Schema for the five-console product upgrade:
--   * richer job posting fields (industry, employment type, seniority band,
--     openings, contact) so candidates from any discipline can apply
--   * async interview modes are now allowed (questions generated up-front)
--   * a question bank large enough to build level-aware practice sets
--   * conversation storage for the contextual AI assistant
--   * an event ledger that feeds the streak, daily goal and celebration surface
--   * content tables the admin console manages (announcements, audit helpers)
--
-- Every statement is idempotent so the migration can be re-run safely.

-- ---------------------------------------------------------------------------
-- Jobs: any field, any industry, freshers and experienced
-- ---------------------------------------------------------------------------
ALTER TABLE jobs
  ADD COLUMN IF NOT EXISTS industry text,
  ADD COLUMN IF NOT EXISTS employment_type text NOT NULL DEFAULT 'full_time',
  ADD COLUMN IF NOT EXISTS seniority text NOT NULL DEFAULT 'entry',
  ADD COLUMN IF NOT EXISTS openings integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS min_experience_months integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS max_experience_months integer,
  ADD COLUMN IF NOT EXISTS work_mode text NOT NULL DEFAULT 'onsite',
  ADD COLUMN IF NOT EXISTS views integer NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_employment_type_check') THEN
    ALTER TABLE jobs ADD CONSTRAINT jobs_employment_type_check
      CHECK (employment_type IN ('full_time', 'internship', 'part_time', 'contract', 'apprenticeship'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_seniority_check') THEN
    ALTER TABLE jobs ADD CONSTRAINT jobs_seniority_check
      CHECK (seniority IN ('intern', 'entry', 'associate', 'mid', 'senior', 'lead', 'manager'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_work_mode_check') THEN
    ALTER TABLE jobs ADD CONSTRAINT jobs_work_mode_check
      CHECK (work_mode IN ('onsite', 'hybrid', 'remote'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'jobs_openings_check') THEN
    ALTER TABLE jobs ADD CONSTRAINT jobs_openings_check CHECK (openings >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS jobs_industry_idx ON jobs(industry) WHERE status = 'open';
CREATE INDEX IF NOT EXISTS jobs_location_idx ON jobs(location) WHERE status = 'open';

-- ---------------------------------------------------------------------------
-- Role catalogue: industry + interview focus so pickers can group by field
-- ---------------------------------------------------------------------------
ALTER TABLE role_catalog
  ADD COLUMN IF NOT EXISTS industry text NOT NULL DEFAULT 'Technology',
  ADD COLUMN IF NOT EXISTS seniority_band text NOT NULL DEFAULT 'entry';

CREATE INDEX IF NOT EXISTS role_catalog_industry_idx ON role_catalog(industry, name);

-- ---------------------------------------------------------------------------
-- Skills: keep a discipline label so roadmap phases can be grouped
-- ---------------------------------------------------------------------------
ALTER TABLE skills
  ADD COLUMN IF NOT EXISTS discipline text NOT NULL DEFAULT 'general';

-- ---------------------------------------------------------------------------
-- Interview questions: level, skill, and whether it needs a coding answer
-- ---------------------------------------------------------------------------
ALTER TABLE interview_questions
  ADD COLUMN IF NOT EXISTS level integer NOT NULL DEFAULT 2,
  ADD COLUMN IF NOT EXISTS topic text,
  ADD COLUMN IF NOT EXISTS skill_name text,
  ADD COLUMN IF NOT EXISTS sample_answer text,
  ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'conceptual';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'interview_questions_level_check') THEN
    ALTER TABLE interview_questions ADD CONSTRAINT interview_questions_level_check
      CHECK (level BETWEEN 1 AND 5);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'interview_questions_kind_check') THEN
    ALTER TABLE interview_questions ADD CONSTRAINT interview_questions_kind_check
      CHECK (kind IN ('conceptual', 'coding', 'dsa', 'behavioral', 'situational', 'system_design', 'sql', 'aptitude', 'project'));
  END IF;
END $$;

ALTER TABLE interview_sessions
  ADD COLUMN IF NOT EXISTS target_job_id uuid REFERENCES jobs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS max_level integer NOT NULL DEFAULT 3;

-- ---------------------------------------------------------------------------
-- Assistant conversations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS assistant_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  context jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS assistant_messages_user_idx ON assistant_messages(user_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Engagement ledger: XP, celebrations, daily goals
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS engagement_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  event_type text NOT NULL,
  label text NOT NULL,
  points integer NOT NULL DEFAULT 0,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  event_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS engagement_events_user_idx ON engagement_events(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS engagement_events_user_date_idx ON engagement_events(user_id, event_date);

CREATE TABLE IF NOT EXISTS daily_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  goal_date date NOT NULL,
  target_points integer NOT NULL DEFAULT 30,
  achieved_points integer NOT NULL DEFAULT 0,
  completed_at timestamptz,
  UNIQUE (user_id, goal_date)
);

-- ---------------------------------------------------------------------------
-- Admin content: announcements shown to a role or everyone
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL,
  audience text NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin')),
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz
);
CREATE INDEX IF NOT EXISTS announcements_active_idx ON announcements(active, created_at DESC);

-- ---------------------------------------------------------------------------
-- Recruiter pipeline: richer application lifecycle + notes
-- ---------------------------------------------------------------------------
ALTER TABLE applications
  ADD COLUMN IF NOT EXISTS stage text NOT NULL DEFAULT 'applied',
  ADD COLUMN IF NOT EXISTS match_score numeric(5, 2),
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'applications_stage_check') THEN
    ALTER TABLE applications ADD CONSTRAINT applications_stage_check
      CHECK (stage IN ('applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS application_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS application_notes_application_idx ON application_notes(application_id, created_at DESC);

-- ---------------------------------------------------------------------------
-- Mentor: session feedback on candidate mock interviews
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mentor_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  candidate_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  session_id uuid REFERENCES interview_sessions(id) ON DELETE CASCADE,
  rating integer CHECK (rating BETWEEN 1 AND 5),
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mentor_feedback_candidate_idx ON mentor_feedback(candidate_id, created_at DESC);
