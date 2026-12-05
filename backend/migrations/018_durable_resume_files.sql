-- 018_durable_resume_files.sql
--
-- Resume uploads used to be written to the container's local disk
-- (uploads/resumes). On ephemeral hosts (Render free tier, Cloud Run, any
-- container that is rebuilt on deploy) that directory is wiped on every
-- redeploy, so the file behind a resume version disappeared while the row and
-- its parsed data stayed in Postgres.
--
-- The file bytes are now stored next to the metadata, so a resume survives a
-- redeploy with no paid disk or object-storage bucket. The column is nullable:
-- rows written before this migration keep working (the parsed data is what the
-- app reads), and the API falls back to local disk when RESUME_STORAGE=disk.
--
-- Sizing: resume files are capped at 5 MB by the API, and Postgres TOASTs a
-- large bytea out of the main heap, so it does not slow down row scans. The
-- database is Neon's 0.5 GB free tier — a handful of demo resumes is a few MB.

ALTER TABLE resume_versions
  ADD COLUMN IF NOT EXISTS file_bytes bytea,
  ADD COLUMN IF NOT EXISTS file_stored_at timestamptz;
