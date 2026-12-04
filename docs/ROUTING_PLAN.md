# Routing & Landing Redesign — plan and progress

Last updated: **2026-12-04**

Goal (from the request):

1. A public **landing page** that shows the catalogue and one **login button per
   role**, instead of a single login screen that switches UI by account role. Admin
   logs in at `/admin/login`.
2. Real **URLs** per screen for every role, working browser **back/forward**, and a
   **404 error page** for unknown paths that links back to the user's home space.
3. **Separate API endpoint namespaces** per role for their spaces and UI.
4. Rename `placement_team` → **`placement_team`** across the whole project.

Status legend: `[ ]` planned · `[~]` in progress · `[x]` done and verified.

---

## 1. URL map (implemented)

| Path | Who | Screen |
|---|---|---|
| `/` | public | Landing: catalogue + one sign-in button per role |
| `/candidate/login` | public | Login, candidate branding (`?next=` honoured) |
| `/recruiter/login` | public | Login, recruiter branding |
| `/placement/login` | public | Login, placement-team branding |
| `/mentor/login` | public | Login, mentor branding |
| `/admin/login` | public | Login, admin (the only admin entry) |
| `/register` | public | Candidate self sign-up (opens the candidate login page in register mode; a legacy `/register/staff` is still handled by the register form) |
| `/candidate` | candidate | Overview (home) |
| `/candidate/resume` | candidate | My resume |
| `/candidate/roles` | candidate | Role matches |
| `/candidate/roadmap` | candidate | Skill roadmap |
| `/candidate/tests` | candidate | Mock tests |
| `/candidate/interviews` | candidate | Mock interviews |
| `/candidate/jobs` | candidate | Explore jobs |
| `/candidate/probability` | candidate | Placement probability |
| `/recruiter` | recruiter | Overview |
| `/recruiter/jobs` | recruiter | My jobs |
| `/recruiter/jobs/new` | recruiter | Post a job (edit reuses this URL via router state) |
| `/recruiter/applicants` | recruiter | Applicants |
| `/recruiter/analytics` | recruiter | Analytics |
| `/recruiter/companies` | recruiter | Companies |
| `/placement` | placement team | Overview |
| `/placement/students` | placement team | Students |
| `/placement/batches` | placement team | Batches |
| `/placement/drives` | placement team | Placement drives |
| `/placement/assignments` | placement team | Assigned tests |
| `/placement/outcomes` | placement team | Outcomes |
| `/mentor` | mentor | Overview |
| `/mentor/mentees` | mentor | My mentees (review + assign) |
| `/mentor/reviews` | mentor | Review queue |
| `/mentor/feedback` | mentor | Feedback thread |
| `/admin` | super admin | Overview |
| `/admin/users` | super admin | User directory |
| `/admin/announcements` | super admin | Announcements |
| `/admin/skills` | super admin | Skill catalogue |
| `/admin/audit` | super admin | Audit log |
| `/admin/health` | super admin | System health |
| `*` (anything else) | any | **Error page**: "page not found" + link to that user's home, or to `/` when signed out |

Rules (all verified in the browser):

- The **home** of each space is the bare space path (`/recruiter`), never a
  `/…/overview` alias, so there is one URL per screen. Nav items use that exact URL.
- Signed-out user opens a protected URL → sent to that space's login with a
  `?next=` return path; after sign-in they land on it (only if it points inside
  the workspace they signed in to — a crafted `?next=/admin` is ignored).
- Signed-in user opens **another role's** space → error page explaining the path is
  not part of their space, with a link to their own home (authorization is still
  enforced server-side; the UI never leaks data).
- An unknown path **inside** a workspace (e.g. `/candidate/nope`) keeps its URL and
  shows the error page; it is not silently rendered as the home screen.
- `/admin/*` is the only way into the admin space; there is no admin button on the
  landing page (deliberate — only the footer link).
- Refresh on any of these URLs works (SPA fallback already configured in
  `frontend/netlify.toml` and `frontend/nginx.conf`).

---

## 2. API endpoint namespaces

| Space | API prefix |
|---|---|
| Auth (shared) | `/api/v1/auth/*` |
| Candidate | `/api/v1/me/*`, `/api/v1/resumes/*`, `/api/v1/jobs/*`; candidate-space calls use **`/api/v1/candidate/*`** |
| Recruiter | `/api/v1/recruiter/*` |
| Placement team | **`/api/v1/placement/*`** (the only namespace for this space; the legacy `/api/v1/officer` mount has been removed) |
| Mentor | `/api/v1/mentor/*` |
| Admin | `/api/v1/admin/*` |

Every route keeps its `requireRoles(...)` guard.

---

## 3. Placement team naming (`placement_team`)

- Role slug, TypeScript unions, route keys and seed users are `placement_team`
  (`placement_team.N@example.test`).
- Migration `016_rename_placement_team.sql` renames `roles.slug` and
  `staff_invites.role_slug`; `user_roles` / `role_permissions` follow by id.
- Migration `017_placement_institutions.sql` renames the scope table
  `institution_officers` → `placement_institutions`.
- No part of the project is called "officer" any more: backend module
  `src/placement/*`, frontend module `src/placement/*`, API `/api/v1/placement/*`.
- The placement console now calls the `/api/v1/placement/*` namespace.
- Demo login: **`placement_team.1@example.test`**.

---

## 4. Implementation steps

| # | Step | Status |
|---|---|---|
| 1 | Plan written (this file) | [x] |
| 2 | Rename role slug in backend, seed, tests, migrations (new `016`), apply migration + re-seed | [x] |
| 3 | Backend: mount `/api/v1/placement` only (legacy `/api/v1/officer` removed); rename module + `institution_officers` table | [x] |
| 4 | Frontend: `react-router-dom` wiring, `SpaceLayout` guard, route table per role | [x] |
| 5 | `ConsoleShell` nav → `<NavLink>` with real URLs (back/forward works) | [x] |
| 6 | Landing page at `/`, per-role `/…/login`, `/admin/login`, `/register` | [x] |
| 7 | `NotFound` page with "back to my home" link | [x] |
| 8 | Guard: wrong space / signed-out redirect with `?next=` | [x] |
| 9 | Verify: lint, unit tests, browser click-through of every URL + back/forward | [x] |
| 10 | Update `docs/FEATURE_STATUS.md`, role feature docs, credentials doc | [x] |

---

## 5. How each console became route-driven

- `frontend/src/shared/sections.ts` — `createSectionRouting(prefix, sections)`
  turns one list of `{ name, slug, label }` into both the nested `<Route>` table
  and the `ConsoleShell` nav items, so a nav click and a typed URL can never
  disagree. The section *name* is unchanged for the screens themselves
  (`onNavigate('Mock tests')` still works), only the URL is derived from it.
- Candidate: `CANDIDATE_SECTIONS` is now the single source of truth (it already
  mapped names → paths); the console renders one `<Route>` per section.
- Recruiter / placement / mentor / admin: each screen was extracted into a small
  component that receives the console's loaded data, and the console shell renders
  `<Routes>` with one nested `<Route path="…">` per section.
- Legacy aliases (`/with/overview`, `/admin/catalogue`, `/admin/system`,
  `/register?mode=…`) are no longer part of the app; the `/…/overview` aliases are
  gone because the bare space is the home.

## 6. Progress log

- 2026-12-03 · Explored: `react-router` was mounted but each console kept `active`
  in local state behind a shared "Overview" URL — that is the reported bug.
- 2026-12-03 · Fixed earlier (separate issue): mobile drawer toggle was hidden.
- 2026-12-03 · Added `path` to every nav item and switched `ConsoleShell` to
  `<NavLink>` with normalised trailing slashes; every console now has a nested
  route per section, `SpaceLayout` guards each space, `/register` exists, and
  `NotFound` is rendered for unknown in-space paths too.
- `/api/v1/recruiter/overview` added: the recruiter Overview and Analytics screens
  called it and it did not exist (both were silently empty). It returns job
  counts (total/open/draft/seats), the stage funnel and the latest 5 applications,
  scoped to the caller's company memberships like every other recruiter route.
- 2026-12-03 · Verified in headless Chrome as all five roles: nav changes the
  URL; back/forward works; refresh keeps the screen; signed-out deep link
  redirects with `?next=`; wrong-space access shows the error page with a link
  home; unknown paths show the 404 page; `/…/overview` aliases are gone.
- 2026-12-04 · Re-verified end to end after the routing work: `.qa/routing/verify.mjs`
  reports **120/120 checks passed** (`.qa/routing/verify-2026-12-04.txt`). The QA
  script itself was fixed: it waited for `networkidle`, which never happens once a
  console is mounted (background data requests keep the page busy), so the run
  timed out before its summary. It now waits for `domcontentloaded` plus explicit
  element/URL conditions and retries the login fill until React has hydrated the
  input.
- Still open: promote `.qa/routing/verify.mjs` to a Playwright spec so this map is
  regression-tested by `npm run test:e2e` (`docs/FEATURE_STATUS.md` §8, item 5).
