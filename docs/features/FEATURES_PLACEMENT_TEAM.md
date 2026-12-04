# Placement team (T&P admin) — complete feature walkthrough

Log in as `placement_team.1@example.test` or `placement_team.2@example.test`
(`PlacePrep-Dev-2026!`). A placement-team member is scoped to an **institution**
(`placement_institutions`); students, batches, drives and analytics are limited to it.
Frontend space: **`/placement`**. API prefix: **`/api/v1/placement`** (the only
namespace for this space — the old `/officer` API and `institution_officers`
table no longer exist).

Sidebar: **Overview · Students (badge) · Batches (badge) · Placement drives (badge) ·
Assigned tests · Outcomes**, then Sign out.

| Path | Screen (header) | Backing API |
|---|---|---|
| `/placement` | Overview | `GET /api/v1/placement/dashboard`, `GET /api/v1/placement/drives` |
| `/placement/students` | Students | `GET /api/v1/placement/students`, `POST /api/v1/placement/outcomes` |
| `/placement/batches` | Batches | `GET/POST /api/v1/placement/batches`, `POST /api/v1/placement/import` |
| `/placement/drives` | Placement drives | `GET/POST /api/v1/placement/drives`, `GET /api/v1/placement/available-jobs` |
| `/placement/assignments` | Assigned tests | `GET /api/v1/placement/assignments` |
| `/placement/outcomes` | Outcomes | `GET /api/v1/placement/outcomes` |

Each row is a real route (browser back/forward and refresh work). The bare
`/placement` is the Overview — there is no `/placement/overview` alias.

---

## 1. Overview (batch readiness)

Verified panels: **Resume readiness**, **Weakest topics**, **Department performance**.

- **Resume-ready %** uses the thresholds `ready 80 / almost 65 / needsWork 45`
  (`platform_settings.resume_thresholds`).
- Readiness distribution (Not ready / Getting there / Ready), average resume score,
  average assessment score.
- **Weakest topics** heatmap across the batch.
- **Department performance**: branch × readiness comparison.

---

## 2. Students

- Table of every candidate in your institution: name, email, branch, batch, CGPA,
  resume score, verdict, streak, last active.
- Search and filter by batch, branch, readiness bucket, at-risk flag.
- Row actions: **Open profile** (scores, analyses, attempts, interviews, roadmap),
  **Assign test**, **Message** (creates an access/handoff message), **Export row**.
- CSV export of the current filtered view.

Bulk onboarding — two ways:

1. **Paste CSV** in Batches → target batch picker → header-row tolerant parser for
   `email,name,cgpa,branch,year` → live row count on the button → result notice shows
   imported and skipped/duplicate counts (`POST /api/v1/placement/import`).
2. `POST /api/v1/placement/batches` then the same import call with the batch id.

---

## 3. Batches

Verified panels: **Create a batch**, **Bulk import students**, **Your batches**.

- List of batches/departments with member counts and average readiness.
- **Create batch**: name, branch, graduation year.
- **Bulk import students**: pick the target batch, paste CSV, live row count, then a
  result notice with imported and skipped/duplicate counts.
- Delete is guarded: a batch with students must be emptied or reassigned first.

---

## 4. Placement drives

Verified panels: **Launch a drive**, **Drive schedule** (12 seeded drives).

- **Launch a drive**: pick a job, set minimum CGPA and eligible branches/years.
- **Drive schedule**: company, job, status (**open / draft**), open/close dates.

---

## 5. Assigned tests

- Assign an assessment to a batch (or selected students) with a **deadline**:
  `POST /api/v1/placement/assignments` → rows in `assessment_assignments`.
- Track completion: assigned / started / submitted / missed, per batch.
- **Remind** sends a notification to those who have not started.
- The candidate sees these under Mock tests as "assigned by your placement cell" and
  earns the normal test XP.

---

## 6. Outcomes (placement statistics)

- Record results per student/job: applied · OA cleared · interview cleared · offer ·
  rejected (`outcome_records`).
- Breakdown by company: offers, packages (min/median/max), conversion rate.
- Export CSV/PDF for management or accreditation.
- These outcomes also feed the calibration notes for the probability model.

---

## 7. Placement-team rules

| Rule | Detail |
|---|---|
| Institution isolation | a query for another institution's student returns 403, not an empty 200 |
| Read-only on candidates' resumes | the team can read analyses, not edit or re-upload |
| Accounts | created by **invite only** — `staff_invites` with `role_slug='placement_team'` and `institution_id` (see `docs/CREDENTIALS_AND_USERS.md` §4.2) |
| Mentor link | the team sees which mentor each student is assigned to; reassignment goes through the mentor console |
