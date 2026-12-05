# Feature status — PlacePrep AI

Last updated: **2026-12-04** · Environment: **local only** (PostgreSQL 16 on
`:5432`, API `:4000`, web `:5173`). Not deployed.

Legend: `[x]` verified in this session (browser, API call, or SQL) ·
`[~]` implemented, not exercised here · `[ ]` not implemented.

Verification method for this update: `npm run lint` (tsc, both workspaces) and
`npm test` (frontend 2 + backend 34) pass; the headless-Chrome walk-through
`.qa/routing/verify.mjs` (profile:
`C:\Program Files\Google\Chrome\Application\chrome.exe`) logged in as all five
roles, opened **every** workspace URL, clicked the sidebar, pressed back/forward,
reloaded, and checked signed-out `?next=` redirects, wrong-space access, 404s and
the mobile drawer: **120/120 checks passed** (`.qa/routing/verify-2026-12-04.txt`).

---

## 0. Fixed in this session

| Item | Symptom | Root cause | Fix | Verified |
|---|---|---|---|---|
| [x] Mobile navigation | "There is no navigation present" — on any window narrower than 860 px the sidebar slides off-canvas and nothing opened it | `ConsoleShell` rendered the ☰ button with inline `style={{ display: 'none' }}` and nothing re-enabled it; `visual-kit.css` only gives a drawer, not a toggle | removed the inline style, gave the button `.console-menu-toggle` (hidden ≥ 861 px, shown ≤ 860 px), added `aria-expanded` | 390 px & 768 px: toggle visible, click → sidebar x −286 → 0, 9 nav items; 1440 px: sidebar always visible, toggle hidden |
| [x] URLs never changed | Every console screen shared one address (`/candidate`, `/admin`, …), so back/forward, bookmarks and refresh could not reach a screen | each console kept `active` in local state; the nav was a list of `<button>`s; the route table had one wildcard per space | nav items carry a `path` and render as `<NavLink>`; every console declares its screens once (`shared/sections.ts` / `candidate/sections.ts`) and renders one nested `<Route>` per screen; `SpaceLayout` guards each space; `/register` added; `NotFound` used for unknown in-space paths | see §0.1 |
| [x] Landing / login split | One login form guessed the workspace from the account; no per-role URLs | `AuthPage` was mounted once at `/` | landing page lists all five workspaces with one sign-in button per role (`/candidate/login`, `/recruiter/login`, `/placement/login`, `/mentor/login`, `/admin/login`), candidate self sign-up at `/register` | see §0.1 |

### 0.1 Routing verification (headless Chrome, all five roles)

| Check | Result |
|---|---|
| Landing lists 5 workspaces; each card links to its own `/…/login` | [x] 5 cards, 5 distinct login hrefs; no `/…/overview` links anywhere |
| `/register` opens the candidate sign-up form | [x] heading "Make room for what's next", role picker present |
| Sign-in lands on the workspace home | [x] `/candidate`, `/recruiter`, `/placement`, `/mentor`, `/admin` |
| Every screen renders at its own URL (8 candidate + 6 recruiter + 6 placement + 4 mentor + 6 admin) | [x] header + panel content matched on all 30 URLs; the matching sidebar item is `aria-current`/`.is-active` |
| Sidebar click changes the URL | [x] each role: click → `/…/<screen>` |
| Browser back / forward | [x] back → space home, forward → the screen |
| Refresh keeps the screen | [x] reload on `/candidate/jobs`, `/recruiter/analytics`, `/placement/outcomes`, `/mentor/reviews`, `/admin/users` |
| Signed-out deep link | [x] `/candidate/resume` → `/candidate/login?next=%2Fcandidate%2Fresume` (same for all 5 spaces) |
| `?next=` honoured after sign-in | [x] candidate returns to `/candidate/resume` |
| Crafted `?next=/admin` on a candidate login | [x] ignored, lands on `/candidate` (no open redirect) |
| Wrong-space access | [x] each role opening each other role's home sees "That page lives in the … workspace" with a link back to its own home |
| Unknown in-space path (`/candidate/nope`, `/admin/nope`, …) | [x] URL kept, 404 page shown (not silently the home screen) |
| Removed aliases (`/…/overview`) | [x] 404 page, not a redirect |
| Signed-out unknown path (`/totally/unknown`) | [x] 404 page with "Back to all workspaces" → `/` |
| Signed-in candidate opening `/admin/login` | [x] sent to `/candidate` |
| Mobile drawer at 390 px | [x] toggle opens the sidebar (x = 0) |

---

## 1. Authentication & accounts

| Status | Feature | Where |
|---|---|---|
| [x] | Login with email + password | `AuthPage` → `POST /auth/login` |
| [x] | Session restore on refresh (HttpOnly refresh cookie, boot screen, no login flash) | `App.tsx` → `POST /auth/refresh` |
| [x] | Sign out from sidebar + header | `ConsoleShell` |
| [x] | Candidate self-registration | Sign-up form → `POST /auth/register` |
| [x] | Staff registration with one-time invite code | `POST /auth/register/staff` + `staff_invites` |
| [~] | Forgot / reset password | `POST /auth/forgot`, `/auth/reset` exist; no mail adapter locally |
| [~] | Email verification | column + endpoint exist; new local accounts can sign in immediately |
| [ ] | 2FA (TOTP) | not built |
| [~] | Account deletion / data export (GDPR) | routes present, not exercised |

---

## 2. Candidate console

| Status | Feature |
|---|---|
| [x] | Sidebar with 8 workspaces, active state, header title per screen |
| [x] | One URL per screen: `/candidate`, `/resume`, `/roles`, `/roadmap`, `/tests`, `/interviews`, `/jobs`, `/probability` (nav `<NavLink>`, back/forward, refresh) |
| [x] | Explore jobs keeps its Jobs / Companies / My applications tab in the URL (`/candidate/jobs?tab=companies`) |
| [x] | Overview: stat tiles show `—` until a resume is analysed |
| [x] | Resume upload, versions, parsed-data editor, analysis, verdict, issues |
| [x] | Role matches: 40 roles, fit %, must-have vs good-to-have, apply-now buckets |
| [x] | Skill roadmap: phases, tasks, XP on completion |
| [x] | Mock tests: list, instructions, timer, autosave, submit, report |
| [x] | Mock interviews: type/level/duration/mode, question bank preview, report |
| [x] | Explore jobs: filters, details, save, apply (application note) |
| [x] | Placement probability: breakdown, confidence, what-if, trend |
| [x] | Ask AI assistant (grounded in real scores), voice in/out |
| [x] | XP toasts, daily goal (30 XP), streak badge, milestones |
| [ ] | Resume builder with 5 templates + PDF/DOCX export (spec Module B) |
| [ ] | Real cover-letter generator |

---

## 3. Recruiter console

| Status | Feature | Note |
|---|---|---|
| [x] | Nav: Overview, My jobs, Post a job, Applicants, Analytics, Companies | |
| [x] | Routes: `/recruiter`, `/jobs`, `/jobs/new`, `/applicants`, `/analytics`, `/companies` (unknown paths → 404 page) | |
| [x] | Overview shows **Pipeline funnel** + **Latest applications** | `GET /api/v1/recruiter/overview` — company-scoped job counts, stage funnel, last 5 applications |
| [x] | My jobs → "Your job postings" | `recruiter.1` sees an empty list (demo jobs belong to the other seeded recruiters) — use Post a job |
| [x] | Post a job form (role picker, industry, skills, CGPA, rounds, package, work mode…) | |
| [x] | Applicants ranked by match, drawer with resume, shortlist/reject | |
| [x] | Analytics → **Stage distribution** | |
| [x] | Companies → "Your companies" (9 for `recruiter.1`) | |
| [~] | Blind screening toggle, bulk emails | UI present, delivery needs mail adapter |

---

## 4. Placement team console

| Status | Feature | Note |
|---|---|---|
| [x] | Overview: **Resume readiness**, **Weakest topics**, **Department performance** | |
| [x] | Routes: `/placement`, `/students`, `/batches`, `/drives`, `/assignments`, `/outcomes`; data read from `/api/v1/placement/*` | |
| [x] | Students table with filters and CSV export | |
| [x] | Batches: **Create a batch**, **Bulk import students** (paste CSV), **Your batches** | |
| [x] | Drives: **Launch a drive**, **Drive schedule** (12 seeded) | |
| [x] | Assigned tests + reminders | |
| [x] | Outcomes (offers, packages, conversion) | |

---

## 5. Mentor console

| Status | Feature | Note |
|---|---|---|
| [x] | Overview: **Your roster**, **Progress snapshot** | |
| [x] | Routes: `/mentor`, `/mentees`, `/reviews`, `/feedback` | |
| [x] | My mentees → **Assigned mentees** (10 across 2 mentors) | |
| [x] | Review queue → **Resume reviews** (approve / needs work / flag) | |
| [x] | Feedback → **Feedback thread** | |
| [~] | Human interview evaluation (rubric 1–10, stored separately from AI) | API done, UI minimal |

---

## 6. Super admin console

| Status | Feature | Note |
|---|---|---|
| [x] | Overview: **Platform snapshot**, **Recent audit entries** | |
| [x] | Routes: `/admin`, `/users`, `/announcements`, `/skills`, `/audit`, `/health`; sign-in only at `/admin/login` | |
| [x] | User directory → **All users** (18) | |
| [x] | Announcements → **Publish an announcement** | |
| [x] | Skill catalogue → **Skills** (43) | |
| [x] | Audit log → **Audit trail** | |
| [x] | System health → **Runtime health** + **Database row counts** | |
| [~] | Change role / suspend / restore / invite staff | API done; exposed via API + SQL today |
| [ ] | Edit scoring weights / thresholds from the UI | SQL for now (`platform_settings`) |

---

## 7. Platform / infrastructure

| Status | Item | Evidence |
|---|---|---|
| [x] | PostgreSQL 16 local, 15 migrations applied | `schema_migrations` |
| [x] | Seed (18 users, 40 roles, 100 questions, 32 open jobs, 10 analyses, 16 attempts, 10 interviews, 18 drives) | psql counts |
| [x] | API health returns `database: connected` | `GET /api/v1/health` |
| [x] | Lint clean | `npm run lint` |
| [x] | Production frontend build | `vite build` → `frontend/dist` |
| [~] | Unit tests (36: frontend 2 + backend 34) | `npm test` → all pass |
| [x] | Frontend typecheck (`npx tsc -b`) + production build (`vite build`) after the routing change | both clean |
| [ ] | API integration + Playwright E2E against `placeprep_test` | database created, not migrated |
| [ ] | Hosted Postgres + deployment | guide ready in `docs/DEPLOYMENT.md` §4 |

---

## 8. Remaining work before going live

1. **Deploy**: hosted Postgres (Neon/Supabase) → `db:migrate` + `db:seed` → API on
   Render/Railway → AI service on Render/Fly → Netlify with `frontend/netlify.toml`
   (`docs/DEPLOYMENT.md`). Live deployment: `https://placenprep.netlify.app` →
   `https://jobsim-api.onrender.com` → `https://jobsim-ai.onrender.com`.
2. **Production env on the API**: `NODE_ENV=production`, real
   `JWT_ACCESS_SECRET`, `FRONTEND_URL` = the Netlify URL, `API_PORT=10000` (a
   literal: Render's env-var editor does not expand `$PORT`, and 10000 is
   Render's default web-service port). `CLAMAV_HOST` is optional; uploads are
   accepted unscanned unless `REQUIRE_MALWARE_SCAN=true`.
3. ~~Mail adapter for verification / password reset~~ — **done**: `auth/mail.ts`
   (Resend). Without `RESEND_API_KEY`+`MAIL_FROM` the API returns the
   verification link inline and reports `signupEnabled:false`, so the login page
   hides "Create account" and shows the sample accounts.
4. ~~Persistent file storage for resumes~~ — **done**: migration 018 stores the
   bytes in `resume_versions.file_bytes` (`RESUME_STORAGE=database`), so uploads
   survive a redeploy with no disk or bucket.
5. **Test suites** against `placeprep_test`, including regression tests for the
   mobile-navigation fix and the routing map (`/…/overview` gone, `?next=` honoured,
   wrong space refused). The browser walk-through used for this update lives in
   `.qa/routing/verify.mjs` and can be promoted to a Playwright spec.
6. Backlog from the spec: resume builder + export, 2FA, admin UI for scoring weights.

Update this file whenever a status changes; keep the "Last updated" line truthful.
