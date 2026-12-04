# Deferred Product Work

This repository is an early foundation, not a production-ready placement platform. The workspace began with a product prompt and no existing application. Work is being staged in the prompt's build order so security and data ownership can be established before candidate data is handled.

## Routing / URL update — 2026-12-04 (verified)

| item | status | evidence |
|---|---|---|
| Route-driven consoles | done | every console declares its screens once (`shared/sections.ts`, `candidate/sections.ts`) and renders one nested `<Route>` per screen; sidebar is a `<NavLink>` list — `docs/ROUTING_PLAN.md` |
| Per-space guard / `?next=` / 404 | done | `shared/guards.tsx` (`SpaceLayout`, `postLoginTarget`), `shared/NotFound.tsx`; open-redirect guard ignores `?next=` outside the signed-in space |
| Landing + per-role login | done | `/` lists five workspaces with one sign-in button each; `/admin/login` is the only admin door; `/register` is a real route |
| Browser walk-through | re-run 2026-12-04 | `.qa/routing/verify.mjs` → `.qa/routing/verify-2026-12-04.txt` (all five roles) |
| Regression tests for the routing map | **not yet** | `.qa/routing/verify.mjs` is a dev script; promote to a Playwright spec (see `docs/FEATURE_STATUS.md` §8) |

## Verification Gate — 2026-10-03

> Note: the rows below pre-date the placement / mentor / admin work and are kept
> for history. See `docs/FEATURE_STATUS.md` for the current status of those consoles.

| item | status | evidence |
|---|---|---|
| Test database isolation | implemented; local container execution blocked | PostgreSQL guard tests pass 8/8; Docker CLI is unavailable, so no local DB changes were applied |
| Candidate milestone 10 | complete in repo | candidate auth, resume analysis, role fit, roadmap, assessments, interviews, and placement probability are present in the backend/frontend codebase |
| Recruiter milestone 11, slice 1 | complete in repo | recruiter job creation and applicant review workspace are implemented in the frontend and backend job routes |
| Placement team milestone 11, slice 2 | superseded — see below | implemented as the placement team console (`/placement`, `/api/v1/placement/*`) |
| Mentor milestone 11, slice 3 | superseded — see below | implemented as the mentor console (`/mentor`) |
| Scheduling and notifications milestone 11, slice 4 | not started | shared calendar slots, reminders, and notification flows remain pending |
| Admin milestone 12 | superseded — see below | implemented as the super-admin console (`/admin`) |
| Full DB-backed verification | pending fresh isolated validation | no fresh local PostgreSQL validation was run in this session, and Docker-based DB startup is unavailable here |
| Acceptance gaps | open | coding sandbox, probability history snapshots, and full-stack local verification remain; placement/mentor/admin consoles are now built |

- **Gate status:** the test database setup and safety checks are implemented. Local integration/E2E reruns are blocked until Docker is available or a permitted local PostgreSQL instance is configured.
- **Open issue:** the account-export 500 was intermittent and has no known root cause; it has not been reproduced in this workspace during the current session.
- **Next verification:** copy `backend/.env.test.example` to `backend/.env.test`, start the isolated test database, migrate and seed it, then run the API and Playwright suites.

## Remaining build-order milestones

- **Milestones 1-2:** scaffold and schema/seeds are implemented; isolated DB revalidation remains.
- **Milestone 10:** candidate product slice is complete in the repository: auth, resume analysis, role fit, roadmap, assessments, interviews, and probability estimation are implemented.
- **Milestone 11, slice 1:** recruiter job creation and applicant review are implemented.
- **Milestone 11, slice 2:** placement team batch management, student imports, analytics, and assignment workflows are **implemented** (see `docs/features/FEATURES_PLACEMENT_TEAM.md`); isolated DB revalidation remains.
- **Milestone 11, slice 3:** mentor roster, review queue, and feedback are **implemented** (`docs/features/FEATURES_MENTOR.md`); the human interview rubric UI is still minimal.
- **Milestone 11, slice 4:** shared scheduling, reminders, and notifications remain.
- **Milestone 12:** admin directory, announcements, skill catalogue, audit and health screens are **implemented** (`docs/features/FEATURES_SUPER_ADMIN.md`); change-role/suspend UI and editable scoring weights remain.
- **Milestone 13:** full role dashboards and deeper product polish remain.
- **Milestone 14:** continue test-database verification, then harden security, accessibility, performance, i18n, and deployment documentation.

## Acceptance gaps

The prompt's full end-to-end acceptance criteria are not yet fully verified. All five consoles exist and the routing map is verified in the browser; what remains is isolated DB-backed API/E2E suites, a coding sandbox, probability history snapshots, and the deployment hardening listed above. Do not describe the platform as production-ready.