-- 015_request_based_access.sql
--
-- Moves the platform from "anyone can self-register as a staff role" to a
-- request-and-grant model.
--
--   * access_requests  — the one inbox every role uses to ask for something
--                        (mentor, contact with the placement team, recruiter
--                        profile access, admin approval of a new recruiter).
--   * access_grants    — the approved, revocable, expiring permission that is
--                        the ONLY way data moves between roles.
--   * staff_invites    — one-time codes the placement team/admin issue for
--                        mentors and officers (no public signup for staff).
--   * mentor_groups    — a named group a mentor owns so the placement team can
--                        allocate a whole batch to one mentor in one call.
--
-- Every statement is idempotent.

-- ---------------------------------------------------------------------------
-- What can be requested, who can decide it
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_request_kind') THEN
    CREATE TYPE access_request_kind AS ENUM (
      'mentor_assignment',        -- candidate -> placement team: "give me a mentor"
      'placement_contact',        -- candidate/recruiter -> placement team: "talk to me"
      'recruiter_platform_access',-- recruiter -> admin: "approve my company account"
      'candidate_profile_access', -- recruiter -> placement team: "let me see candidates"
      'application_share',        -- candidate -> celebrate/consent: share one application
      'role_elevation'            -- anyone -> admin: "I need an extra role"
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_request_status') THEN
    CREATE TYPE access_request_status AS ENUM ('pending', 'approved', 'rejected', 'cancelled', 'expired');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'access_grant_scope') THEN
    CREATE TYPE access_grant_scope AS ENUM (
      'candidate_pool',   -- placement team -> recruiter: read the institution's candidates
      'application_detail',
      'candidate_contact',
      'mentor_mentee',
      'placement_thread',
      'platform_recruiter'
    );
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- access_requests
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind access_request_kind NOT NULL,
  requester_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requester_role text NOT NULL,
  -- Who is expected to act. NULL means "anyone holding decider_role".
  decider_role text NOT NULL CHECK (decider_role IN ('placement_team', 'super_admin', 'recruiter', 'candidate', 'mentor')),
  decider_id uuid REFERENCES users(id) ON DELETE SET NULL,
  institution_id uuid REFERENCES institutions(id) ON DELETE SET NULL,
  company_id uuid REFERENCES company_profiles(id) ON DELETE SET NULL,
  subject_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  job_id uuid REFERENCES jobs(id) ON DELETE CASCADE,
  application_id uuid REFERENCES applications(id) ON DELETE CASCADE,
  status access_request_status NOT NULL DEFAULT 'pending',
  -- Free-text justification shown to the decider. Never used for authorisation.
  reason text NOT NULL DEFAULT '',
  reason_code text NOT NULL DEFAULT '',
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text NOT NULL DEFAULT '',
  -- A request is not a permanent door: it expires unless someone acts.
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- One open request per (kind, requester, subject) so the button cannot be
-- mashed into ten duplicate rows.
CREATE UNIQUE INDEX IF NOT EXISTS access_requests_one_open_idx
  ON access_requests (kind, requester_id, COALESCE(subject_user_id, requester_id), COALESCE(job_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS access_requests_inbox_idx
  ON access_requests (decider_role, status, created_at DESC);
CREATE INDEX IF NOT EXISTS access_requests_requester_idx
  ON access_requests (requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS access_requests_institution_idx
  ON access_requests (institution_id, status) WHERE institution_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- access_grants
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS access_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  grantee_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  granted_by uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  scope access_grant_scope NOT NULL,
  institution_id uuid REFERENCES institutions(id) ON DELETE CASCADE,
  company_id uuid REFERENCES company_profiles(id) ON DELETE CASCADE,
  candidate_id uuid REFERENCES users(id) ON DELETE CASCADE,
  application_id uuid REFERENCES applications(id) ON DELETE CASCADE,
  request_id uuid REFERENCES access_requests(id) ON DELETE SET NULL,
  note text NOT NULL DEFAULT '',
  revoked_at timestamptz,
  revoked_by uuid REFERENCES users(id) ON DELETE SET NULL,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS access_grants_grantee_idx
  ON access_grants (grantee_id, scope) WHERE revoked_at IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS access_grants_unique_scope_idx
  ON access_grants (grantee_id, scope, COALESCE(institution_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    COALESCE(candidate_id, '00000000-0000-0000-0000-000000000000'::uuid),
                    COALESCE(application_id, '00000000-0000-0000-0000-000000000000'::uuid))
  WHERE revoked_at IS NULL;

-- ---------------------------------------------------------------------------
-- staff_invites — the only way a mentor / officer account can come into being
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS staff_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  role_slug text NOT NULL CHECK (role_slug IN ('mentor', 'placement_team', 'super_admin')),
  institution_id uuid REFERENCES institutions(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  used_by uuid REFERENCES users(id) ON DELETE SET NULL,
  used_at timestamptz,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '30 days'),
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS staff_invites_open_idx
  ON staff_invites (role_slug, created_at DESC) WHERE used_at IS NULL;

-- ---------------------------------------------------------------------------
-- mentor_groups — allocate a whole cohort to one mentor in one action
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS mentor_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mentor_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid REFERENCES institutions(id) ON DELETE SET NULL,
  batch_id uuid REFERENCES batches(id) ON DELETE SET NULL,
  name text NOT NULL,
  focus text NOT NULL DEFAULT '',
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (mentor_id, name)
);

ALTER TABLE mentor_assignments
  ADD COLUMN IF NOT EXISTS group_id uuid REFERENCES mentor_groups(id) ON DELETE SET NULL;

-- ---------------------------------------------------------------------------
-- Recruiter accounts start locked: no company, no jobs, no candidates until
-- the approval request above is granted.
-- ---------------------------------------------------------------------------
ALTER TABLE company_members
  ADD COLUMN IF NOT EXISTS approved_at timestamptz;

-- ---------------------------------------------------------------------------
-- Handoff threads — the conversation attached to a request/grant so roles can
-- talk to each other inside the app instead of off-platform.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS handoff_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES access_requests(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_role text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS handoff_messages_request_idx
  ON handoff_messages (request_id, created_at);

-- ---------------------------------------------------------------------------
-- Platform setting: which roles may self-register. Only candidates by default.
-- ---------------------------------------------------------------------------
INSERT INTO platform_settings (key, value, description)
VALUES (
  'self_registration_roles',
  '["candidate"]'::jsonb,
  'Roles a person may create for themselves at /register. Every other role is created by an admin/placement invite.'
)
ON CONFLICT (key) DO NOTHING;
