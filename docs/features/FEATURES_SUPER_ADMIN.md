# Super Admin — complete feature walkthrough

Log in as `super_admin.1@example.test` or `super_admin.2@example.test`
(`PlacePrep-Dev-2026!`). Full platform access.

Sidebar: **Overview · User directory (badge) · Announcements (badge = active) ·
Skill catalogue · Audit log · System health**, then Sign out.

| Path | Screen (header) | Backing API |
|---|---|---|
| `/admin` | Overview | `GET /api/v1/admin/health` + content totals |
| `/admin/users` | User directory | `GET /api/v1/admin/directory`, `POST /api/v1/admin/users/:id/roles` |
| `/admin/announcements` | Announcements | `GET/POST/PATCH /api/v1/admin/announcements` |
| `/admin/skills` | Skill catalogue | `POST /api/v1/admin/skills` (read from the role catalogue) |
| `/admin/audit` | Audit log | `GET /api/v1/admin/audit` |
| `/admin/health` | System health | `GET /api/v1/admin/health` |

Sign-in is at **`/admin/login`** (the only admin entry; there is no admin button
on the landing page). Each row is a real route (back/forward and refresh work);
`/admin` is the Overview — the old `/admin/catalogue` and `/admin/system` paths
are now `/admin/skills` and `/admin/health`.

---

## 1. Overview (platform KPIs)

Verified panels: **Platform snapshot**, **Recent audit entries**.

- Platform snapshot tiles: total users, resumes analysed, tests submitted,
  interviews, active announcements, skills in the catalogue.
- **Recent audit entries**: the last privileged actions with actor and timestamp.

---

## 2. User directory

Verified panel: **All users** (18 seeded + any account you created).

- Every user: name, email, roles, institution/company, status, created, last active.
- Search by email/name, filter by role and status.
- Actions per user: **Change role** (writes `user_roles` + audit entry),
  **Suspend / Restore** (`users.suspended_at` — soft delete, never a hard delete),
  **Impersonate for support** (audited; banner shown while impersonating).
- **Invite staff**: creates a row in `staff_invites`
  (`code`, `role_slug`, `institution_id`, `expires_at`) which the recipient redeems at
  `POST /api/v1/auth/register/staff`. See `docs/CREDENTIALS_AND_USERS.md` §4.2.
- Pending **access requests** from any role are reviewed here too (approve/reject).

---

## 3. Announcements

Verified panel: **Publish an announcement**.

- Create a platform-wide or role-targeted banner: title, body, severity, active flag,
  start/end window.
- Active announcements appear in every matching user's notifications.
- Deactivate instantly; edits are audited.

---

## 4. Skill catalogue

Verified panel: **Skills** (43 skills with their category and resource count).

- View the 40 roles (`role_catalog`) with industry and their weighted skills
  (must-have vs good-to-have) from `role_skill_weights`.
- Edit weights, activate/deactivate roles, add skills and free resources
  (`skill_resources`) used by the roadmap.
- Reserved for Super Admin — placement team members, recruiters and mentors get 403 on writes.

---

## 5. Audit log

Verified panel: **Audit trail**.

- Every privileged action: who, what (`action`), resource type, details JSON, IP,
  request id, timestamp (`audit_logs`).
- Filter by actor, action, resource, and date range.
- Seeded examples: `settings.updated`, `role_catalog.created`, `institution.verified`,
  `company.verified`, `question.approved`, `user.role_changed`.

---

## 6. System health

Verified panels: **Runtime health**, **Database row counts**.
Measured live from the database (verified on this machine):

| Tile | Source | Typical local value |
|---|---|---|
| Resumes uploaded | `count(resumes)` | 10 |
| Resume analyses | `count(resume_analyses)` | 10 |
| Applications | `count(applications)` | 9 |
| Mock tests submitted | `count(assessment_attempts)` | 16 |
| Interviews | `count(interview_sessions)` | 10 |
| Database | `GET /api/v1/health` | connected |
| AI service | `AI_SERVICE_URL/health` | ok / down |

Plus: schema migration status (`schema_migrations`), question-bank size, and the
number of roles/skills.

---

## 7. Global settings (via API / SQL today)

| Setting | Table / key | Shown in |
|---|---|---|
| Placement probability weights (must total 100) | `platform_settings.scoring_weights` | candidate Placement probability |
| Resume verdict thresholds | `platform_settings.resume_thresholds` | placement dashboards, candidate verdict |
| Feature flags | `feature_flags` | UI gates |
| Consent policy version | `consent_records.policy_version` | candidate settings |

Example:

```sql
update platform_settings
set value = '{"resume":30,"roleFit":20,"assessments":25,"interviews":15,"profile":10}'
where key = 'scoring_weights';
```

---

## 8. What only a Super Admin can do

- Create `super_admin` / `placement_team` / `mentor` invites.
- Change any user's role, suspend or restore an account.
- Edit role catalogue, skill taxonomy, scoring weights, verdict thresholds.
- Moderate the global question bank and verify companies / institutions.
- Read audit logs and view platform-wide analytics.
