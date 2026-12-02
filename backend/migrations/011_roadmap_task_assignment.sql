-- Roadmap tasks can be assigned by a mentor with a deadline. The original
-- schema modelled only the candidate's own weekly plan, so there was nowhere to
-- store a due date or record who assigned the task.
ALTER TABLE roadmap_tasks
  ADD COLUMN IF NOT EXISTS due_at timestamptz,
  ADD COLUMN IF NOT EXISTS assigned_by uuid REFERENCES users(id) ON DELETE SET NULL;
