-- Re-seeding must not grow practice history.
--
-- The seed records each attempt at `started_at = now ± n days`, a different
-- timestamp on every run, and its ON CONFLICT key had no unique constraint
-- behind it, so every re-seed inserted another copy of each attempt together
-- with twelve answers.
--
-- Collapsing "same-day" copies is unsafe: a same-day retake is a legitimate
-- attempt, and deleting an attempt cascades to its answers, which a candidate
-- may have written themselves. This migration only adds the index the seed's
-- ON CONFLICT key needs -- after the seed started keying attempts by a stable
-- day + slot instead of a fresh timestamp on every run. It deletes nothing.
CREATE UNIQUE INDEX IF NOT EXISTS assessment_attempts_seed_key_idx
  ON assessment_attempts (assessment_id, candidate_id, started_at);
