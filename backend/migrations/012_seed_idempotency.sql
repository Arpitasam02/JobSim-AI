-- Seeds and API flows can insert the same notification more than once (a
-- re-seed, or an officer re-assigning an assessment). Give a notification a
-- stable identity of (user, type, title, body) so repeated inserts are a no-op
-- instead of duplicate rows in the candidate inbox.
DELETE FROM notifications n
USING notifications older
WHERE n.user_id = older.user_id
  AND n.notification_type = older.notification_type
  AND n.title = older.title
  AND n.body = older.body
  AND (older.created_at, older.id) < (n.created_at, n.id);

CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_type_title_body_idx
  ON notifications (user_id, notification_type, title, body);

-- The seed's demo companies are addressed by name, so a company name must be
-- unique (the schema already has company_profiles_name_unique_idx). Jobs are
-- seeded per company and title, so give that lookup an index and a constraint.
DELETE FROM jobs j
USING jobs newer
WHERE j.company_id = newer.company_id
  AND j.title = newer.title
  AND newer.created_at > j.created_at;

CREATE UNIQUE INDEX IF NOT EXISTS jobs_company_title_unique_idx
  ON jobs (company_id, title);
