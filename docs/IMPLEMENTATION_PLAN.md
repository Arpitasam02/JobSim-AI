# PlacePrep AI — Build Plan & Progress Tracker

Last updated: 2026-12-04 12:30 IST — routing/URL overhaul landed and re-verified (`docs/ROUTING_PLAN.md`, `docs/FEATURE_STATUS.md` §0.1).

This file is the single source of truth for the current rebuild. It lists every
requested feature, what the codebase looked like before, what was changed, and
what is still pending.

---

## 0. How to read this document

- `[x]` = implemented **and** verified (TypeScript build, unit tests, or a real
  browser render check).
- `[ ]` = not done yet.
- Each item notes the file(s) that own it.

---

## 1. Original bugs behind the requests

| # | User complaint | Root cause found in code | Fix |
|---|---|---|---|
| 6 | “Unexpected error” in Mock interview / Role fit / Skill gaps / Skill roadmap | `app.ts` answered **every** thrown error with `500 INTERNAL_ERROR / An unexpected error occurred.`. Invalid UUID query values (`22P02`) are client errors, and several roadmap handlers leaked a pooled `pg` client because `pool.connect()` had no `try/finally`, exhausting the pool under load. | `backend/src/http.ts` adds `classifyError()` (SQLSTATE → real 4xx/5xx and a human message) and `withTransaction()`. `app.ts` now logs/replies with the classified status. Roadmap handlers release the client in `finally`. |
| 7 | Explore jobs → unexpected error | The old job board crashed when `role_fit_results` had no `role_id` on the join, and the frontend read `meResult.user` from `/auth/me` which returns the profile at the top level (so `resumeData.name` was `undefined` and `EmailGenerator` threw during render). | Rewritten `candidate/CandidateJobs.tsx` uses the shared typed client; the job query uses `LEFT JOIN LATERAL` and never assumes a role fit exists. |
| 2 | Scores must be 0 until a resume exists | Backend already returned 0, but the dashboard showed the top role of *any* role and a placeholder interview score. | `GET /me/dashboard` returns `hasAnalyzedResume`; every tile renders `—` with a “0 until analysed” note. `dataAnalystFit` is read by role slug, not by “whatever ranked first”. |
| 8 | Streak hard-coded to “3 day streak” | The sidebar text was literal; daily progress lived only in `localStorage`. | New `engagement` module writes a real ledger (`engagement_events`), recomputes `practice_streaks` under a row lock, rolls up `daily_goals`, and fires milestone/daily-goal notifications. |
| 11 | Only a handful of roles / no company list | Picker rendered one `<option>` per active role (8 rows in the seed). | Expanded catalogue to **41 roles across 11 industries**; role screen groups by field and searches/sorts; companies tab lists every hiring company with fresher/experienced split. |

---

## 2. Feature status

### A. Authentication & session persistence
- [x] **A1 — Remember the login.** `localStorage.placeprep_saved_login` stores
  email, name and role (**never** the password). The login form prefills it, shows
  a “Last used on this device” chip, and “Keep me signed in” defaults to on.
  `frontend/src/shared/session.ts`, `frontend/src/auth/AuthPage.tsx`.
- [x] **A2 — Silent restore.** On boot the app calls `/auth/refresh`; a valid
  HttpOnly cookie signs the user straight in, with a boot screen instead of a
  flash of the login form. A network error does **not** clear the session hint.

### B. Honest scoring
- [x] **B1 — Resume health, role fit and data-analyst fit are 0 until a resume is
  analysed** (backend + UI), with explicit copy so a zero is never mistaken for a
  real low score.

### C. Jobs
- [x] **C1 — Every field.** `role_catalog.industry` plus `jobs.industry`; the
  recruiter form has a role picker *and* a free-text industry. 41 roles seeded
  across Technology, Data & AI, Design, Business, Finance, Marketing, Healthcare,
  Legal, Education, Media, Government and Science.
- [x] **C2 — Freshers and experienced, every company.** New job filters: search,
  field, experience, work mode, employment type, eligibility toggle; a Companies
  tab and a My-applications tab.
- [x] **C3 — Explore jobs error fixed** (see bug #7).
- [x] New job columns: `employment_type`, `seniority`, `openings`, `work_mode`,
  `min/max_experience_months`, `industry` (migration `014`).

### D. Interviews
- [x] **D1 — Role-aware, level-based questions.** `backend/src/interviews/bank.ts`
  holds a bank graded L1 Fundamentals → L5 Design. A session is built from the
  **job** (if practising for a posting) or the **role**, and the level the
  candidate chooses. `GET /api/v1/question-bank/preview` lets the setup screen
  show real questions before starting.
- [x] **D2 — Programming + DSA, basic → advanced.** 27 DSA prompts spanning
  arrays, strings, hashing, two pointers, sliding window, stacks/queues, linked
  lists, sorting, binary search, trees, heaps, graphs, dynamic programming, bit
  manipulation and system design. Automatically included for
  computer-science/software roles.
- [x] Fixes: human evaluations are no longer stored as `evaluation_type='ai'`
  (the original insert violated the `('ai','human')` CHECK on a non-unique path);
  reports expose the level, topic, kind and a sample answer per question.

### E. “Unexpected error” fixes
- [x] Error classification, connection-release guarantees, and defensive queries
  (see §1).

### F. Engagement
- [x] **F1 — Real streak** with 7-day heatmap, longest streak and practice days.
- [x] **F2 — Daily goal (30 XP), celebrations and encouragement.** A completed
  day shows a confetti banner; every action shows an `+XP` toast; milestones at
  3/7/14/21/30/50/100 days push a notification.
- [x] Points: resume 20, test 25, interview 30, coding 20, roadmap task 10,
  application 5, profile 15.

### G. AI assistant + voice
- [x] **G1 — Contextual assistant.** `POST /api/v1/assistant/chat` answers from
  the user's real scores, streak, next task and missing skills, with quick-reply
  chips and one-click navigation. History persists server-side.
- [x] **G2 — Voice in and voice out** for the assistant, plus **voice search**
  in Explore jobs and a speaking option in mock interviews.

### H. Role match / roadmap depth
- [x] **H1 — All role matches**, grouped by industry, searchable, sortable, with
  must-have vs good-to-have and a per-role skill-gap panel.
- [x] **H2 — 4-phase roadmap** (Foundation → Applied practice → Portfolio →
  Interview readiness) over 12 weeks, with progress % and per-phase counters.

### I. Visual
- [x] **I1 — Legible typography.** Root font is 17px (configurable 14–22px) and
  every size is `rem`-based; the header has a live text-size control.
- [x] **I2 — Attractive background.** Gradient mesh backdrop, glass panels, a
  full token system (`frontend/src/visual-kit.css`).

### J. Five role-based consoles with their own APIs

| Role | Console | API prefix |
|---|---|---|
| Candidate | Overview, resume, role fit, roadmap, tests, interviews, jobs, probability | `/api/v1/me`, `/jobs`, `/interviews`, `/tests`, `/engagement`, `/assistant`, `/question-bank` |
| Recruiter | Pipeline overview, jobs, post a job, applicants, analytics, companies | `/api/v1/recruiter`, `/applications` |
| Placement team | Readiness, students, batches, drives, assignments, outcomes | `/api/v1/placement` (only namespace; `/api/v1/officer` removed) |
| Mentor | Roster, progress, resume review, task assignment, feedback thread | `/api/v1/mentor` |
| Platform admin | Health, user directory + role grants, announcements, skills, audit | `/api/v1/admin` |

- [x] **J1 — One real shell** (`ConsoleShell`) with sidebar, sticky header,
  breadcrumb-style subtitle and text-size control for all five roles.
- [x] **J2 — Registration for all five roles**, with invite codes required for
  `placement_team`, `mentor` and `super_admin`.
- [x] **J3 — Separate router files** per role, mounted independently in `app.ts`.
  Role enforcement is still `requireRoles(...)` on every route.

---

## 3. Files added

**Backend**
- `src/http.ts` — error classification, transaction helper, numeric helpers
- `src/interviews/bank.ts` — level-graded question bank (DSA + per-field)
- `src/questions/routes.ts` — question-bank preview API
- `src/engagement/engine.ts`, `src/engagement/routes.ts` — streaks, XP, daily goals
- `src/assistant/context.ts`, `src/assistant/routes.ts` — grounded assistant
- `src/placement/console.ts`, `src/mentor/console.ts`, `src/admin/console.ts`
- `src/candidate/routes.ts` — candidate-space endpoints under `/api/v1/candidate/*`
- `src/http.ts` — `classifyError()` / `withTransaction()`
- `migrations/014_product_upgrade.sql`

**Frontend**
- `src/visual-kit.css` — design system
- `src/shared/client.ts`, `src/shared/session.ts`, `src/shared/ui.tsx`
- `src/candidate/CandidateConsole.tsx`, `CandidateOverview.tsx`,
  `CandidateJobs.tsx`, `PlacementProbability.tsx`
- `src/recruiter/RecruiterConsole.tsx`
- `src/placement/PlacementConsole.tsx`
- `src/mentor/MentorConsole.tsx`
- `src/admin/AdminConsole.tsx`
- `src/auth/LandingPage.tsx` — public catalogue + one door per role
- `src/shared/roles.tsx`, `src/shared/guards.tsx`, `src/shared/sections.ts`, `src/shared/NotFound.tsx` — route table, per-space guard, shared routing helper, 404 page

**Tests**
- `backend/tests/question-bank.test.ts`
- `backend/tests/assistant-and-errors.test.ts`

---

## 4. Verification performed

| Check | Result |
|---|---|
| `tsc --noEmit` backend | clean |
| `tsc --noEmit` frontend | clean |
| `npm run build` (web + api) | succeeds |
| `npm test` (frontend 2 + backend 34) | all pass |
| `npm run lint` (tsc both workspaces) after the routing change | clean |
| Routing walk-through (`.qa/routing/verify.mjs`) | 125/125 checks pass across all five roles — see `docs/FEATURE_STATUS.md` §0.1 |
| Login page renders in a real browser | verified via screenshot, no console errors |
| Register shows candidate-only self-signup (staff roles are invite/request gated) | verified via DOM assertions |
| Candidate console renders with mocked API | see §5 |
| `tsc --noEmit` backend after access module | clean |
| `tsc --noEmit` frontend after recruiter drawer + placement import | clean |
| Backend unit tests | 34/34 pass (`npm test`, 2026-12-04) |

---

## 5. Pending / next

- [x] **Run against a real database.** Done on 2026-12-03: PostgreSQL 16.16
  installed locally (service `postgresql-x64-16`, port 5432), roles/databases
  created by `scripts/setup-db-nodocker.ps1`, `db:migrate` applied 15 migrations,
  `db:seed` completed. Verified live: `GET /api/v1/health` →
  `{"status":"ok","database":"connected"}`, `GET /api/v1/roles` → 40 roles,
  `POST /api/v1/auth/login` as `candidate.1@example.test` → 200.
  Rows: 18 users, 10 analyses, 16 attempts, 10 interviews, 18 drives,
  40 active roles, 100 questions.
- [ ] **Hosted Postgres for the deployed app.** The local database only serves a
  locally running API; the Netlify + hosted-API deployment needs Neon/Supabase/
  RDS. Steps in `docs/DEPLOYMENT.md` §4 (direct URL for migrate/seed, pooled URL
  at runtime, `?sslmode=require`).
- [ ] **API integration + Playwright E2E suites** against `placeprep_test`
  (created but not yet migrated/seeded).
- [x] **Playwright E2E specs updated** for the new console selectors and the
  candidate-only registration flow (staff roles come from invites/requests).
- [ ] **Real LLM for the assistant.** The current assistant is a curated,
  context-aware intent engine — it never invents numbers, but it is not a
  generative model. Wire an LLM behind the same `/assistant/chat` contract when
  one is available (keep the context-grounded fallback).
- [x] **Recruiter applicant detail drawer** — `GET /applications/:id` data now
  opens in an in-page drawer (`frontend/src/recruiter/RecruiterConsole.tsx`):
  full candidate profile, resume highlights and per-application status, with
  shortlist/reject actions inline.
- [x] **Placement bulk import UI** — the Batches tab of the placement console now has
  a paste-CSV importer (`frontend/src/placement/PlacementConsole.tsx`): target-batch
  picker, header-row tolerant parser for `email,name,cgpa,branch,year`, live row
  count on the button, and a skipped/duplicate count in the result notice.
  Backed by `POST /api/v1/placement/import`.
- [x] **Request-based access control for all five roles** — candidate-only
  self-registration; staff created top-down or invited; recruiters start locked
  down and request access; mentors see only assigned candidates; every cross-role
  ask goes through `/api/v1/access` requests with an approve/reject inbox and
  per-request messaging (`backend/src/access/*`, migration `015`).
