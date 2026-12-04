-- Rename the placement-team scope table so nothing in the project is called
-- "officer" any more: institution_officers -> placement_institutions.
--
-- The table holds "which institutions a placement_team user administers", so
-- placement_institutions is the honest name. A fresh database goes through 010
-- (which creates institution_officers) and then this migration, so the guard
-- below makes the rename idempotent and safe on both paths.

DO $$
BEGIN
  IF to_regclass('public.institution_officers') IS NOT NULL
     AND to_regclass('public.placement_institutions') IS NULL THEN
    ALTER TABLE institution_officers RENAME TO placement_institutions;
  END IF;
END
$$;

-- The old index name carried the old table name; recreate it under the new one.
DROP INDEX IF EXISTS institution_officers_institution_idx;
CREATE INDEX IF NOT EXISTS placement_institutions_institution_idx
  ON placement_institutions(institution_id, user_id);

-- Legacy role slug (older databases only; 016 already handles the current name).
UPDATE roles SET slug = 'placement_team', name = 'Placement Team' WHERE slug = 'placement_officer';
UPDATE staff_invites SET role_slug = 'placement_team' WHERE role_slug = 'placement_officer';

-- The primary key constraint kept its generated name; align it with the table.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'institution_officers_pkey'
      AND conrelid = to_regclass('public.placement_institutions')
  ) THEN
    ALTER TABLE placement_institutions RENAME CONSTRAINT institution_officers_pkey TO placement_institutions_pkey;
  END IF;
END
$$;
