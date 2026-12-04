# Mentor / Faculty — complete feature walkthrough

Log in as `mentor.1@example.test` or `mentor.2@example.test`
(`PlacePrep-Dev-2026!`). A mentor sees **only assigned mentees**
(`mentor_assignments`), nothing from the rest of the institution.

Sidebar: **Overview · My mentees (badge) · Review queue (badge) · Feedback**,
then Sign out.

| Path | Screen (header) | Backing API |
|---|---|---|
| `/mentor` | Overview (roster) | `GET /api/v1/mentor/roster` |
| `/mentor/mentees` | My mentees (choose, review, assign task) | `GET /api/v1/mentor/roster`, `GET …/mentees/:id/progress`, `POST …/mentees/:id/reviews`, `POST …/mentees/:id/tasks` |
| `/mentor/reviews` | Review queue (mentees awaiting a review) | `GET /api/v1/mentor/roster` |
| `/mentor/feedback` | Feedback thread | `GET/POST /api/v1/mentor/mentees/:id/feedback` |

Each row is a real route (back/forward and refresh work); `/mentor` is the
Overview, with no `/mentor/overview` alias.

---

## 1. Overview

Verified panels: **Your roster**, **Progress snapshot**.

- Roster of assigned mentees with their latest resume score/verdict.
- **Progress snapshot**: how many are improving, stalled or awaiting a review.

---

## 2. My mentees

Verified panel: **Assigned mentees**.

- Rows: name, branch, CGPA, target roles, resume score, verdict, last review,
  roadmap progress.
- **Open mentee** → profile with: latest analysis (score, sub-scores, verdict), top
  role matches, skill gaps, assessment attempts, interview reports (read-only),
  roadmap tasks.
- **Assign a task**: title, description, week, due date → `roadmap_tasks` with
  `assigned_by` = you; the student sees it in Skill roadmap.
- **Message**: creates a feedback thread entry (see §4).

---

## 3. Review queue (resume review)

Verified panel: **Resume reviews** (the mentor console labels this screen
"Resume review").

- Queue of mentees whose resume has not been reviewed or was flagged.
- **Open review** → the parsed resume with inline annotations per section
  (contact, summary, education, skills, projects, experience).
- Decision: **Approve**, **Needs work**, **Flag** → `resume_reviews` row with a
  summary and structured comments (`{ section, note }[]`).
- Approving does not change the automated score — it is stored separately, so AI and
  human judgements are always shown apart.
- The student receives a notification "Your mentor reviewed your resume — <decision>".

---

## 4. Feedback

Verified panel: **Feedback thread**.

- Threaded conversation per mentee (`mentor_feedback`), oldest → newest.
- Each message: author, timestamp, text; the student sees it in their notifications and
  feedback area.
- Unread markers and a quick composer; supports marking a thread resolved.
- For anything outside a mentor's scope (another department's student, a recruiter
  request) use **Request access** — the `/api/v1/access` inbox handles approval.

---

## 5. Interview evaluation (human side)

- A mentor can open a completed mock interview of an assigned mentee and **evaluate**
  it: rubric 1–10 per dimension with evidence quotes (`interview_evaluations`,
  `evaluation_type='human'`).
- Human scores are stored next to the AI (`rule_based`) evaluation and both are
  displayed separately — the human can override, never erase.
- Build a consolidated scorecard view per mentee across reviews and interviews.

---

## 6. Boundaries

| Rule | Detail |
|---|---|
| Only assigned mentees | a request for an unassigned candidate returns 403 |
| Read-only on resumes | can annotate and decide, cannot upload or delete versions |
| Cannot change scores | automated analysis is immutable; mentor decisions are separate rows |
| Mentor accounts | invite only — `staff_invites` with `role_slug='mentor'` |
