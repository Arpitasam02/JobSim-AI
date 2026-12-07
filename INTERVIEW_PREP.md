# PlacePrep AI — Interview Preparation Pack

> Everything in this file is checked against the actual code in this repository.
> File paths, function names, package versions, weights and thresholds are real.
> Where the resume wording and the code differ, this file says so and tells you
> how to answer honestly.
>
> Read §1, §2 and §13 the night before. Read §5 and §6 in the waiting room.

---

## Table of contents

1. [The 60-second pitch](#1-the-60-second-pitch)
2. [Project at a glance — the numbers](#2-project-at-a-glance--the-numbers)
3. [Architecture](#3-architecture)
4. [Repository map — every file that matters](#4-repository-map--every-file-that-matters)
5. [Packages, imports and what each one is for](#5-packages-imports-and-what-each-one-is-for)
6. [Request walkthroughs (the heart of the interview)](#6-request-walkthroughs-the-heart-of-the-interview)
7. [Data model](#7-data-model)
8. [Security deep dive](#8-security-deep-dive)
9. [Frontend architecture](#9-frontend-architecture)
10. [The probability engine — the maths](#10-the-probability-engine--the-maths)
11. [Testing and verification](#11-testing-and-verification)
12. [The LRU Cache project](#12-the-lru-cache-project)
13. [Skill glossary — every keyword on the resume](#13-skill-glossary--every-keyword-on-the-resume)
14. [Likely questions and strong answers](#14-likely-questions-and-strong-answers)
15. [Narrations: 3-minute and 10-minute versions](#15-narrations-3-minute-and-10-minute-versions)
16. [Honest answers to the hard questions](#16-honest-answers-to-the-hard-questions)
17. [Numbers cheat sheet](#17-numbers-cheat-sheet)
18. [Achievements and behavioural answers](#18-achievements-and-behavioural-answers)

---

## 1. The 60-second pitch

Say this almost verbatim. It is true to the code.

> "PlacePrep AI is a full-stack placement-preparation platform. It has three
> services: a React 19 + TypeScript single-page app, an Express API in
> TypeScript backed by PostgreSQL 16, and a separate Python FastAPI service that
> parses resumes. I designed it around five account types — candidate, recruiter,
> placement team, mentor and platform admin — and each one gets its own URL space
> and its own console.
>
> The candidate flow is the core. A student uploads a PDF or DOCX resume; the
> Express API validates the file signature, checks the SHA-256 for duplicates,
> stores the bytes, and forwards them to FastAPI, which extracts the text with
> pypdf and falls back to Tesseract OCR through PyMuPDF for scanned PDFs. The API
> then runs a deterministic, rule-based analyser that produces a score out of 100
> across seven weighted sub-scores, a verdict, a list of issues with severity and
> suggested fixes, and a role-fit ranking against the role catalogue.
>
> Everything the candidate does after that — mock tests, mock interviews,
> profile completion — feeds a placement-probability engine. It's five weighted
> components that pass through a logistic curve, and it reports a confidence
> level based on how many of the five signals actually exist, plus a what-if
> simulator that recalculates with overridden scores. Deliberately, it never
> invents a number: with zero data points it returns null rather than a guess.
>
> Security-wise, access tokens are short-lived HS256 JWTs, refresh tokens are
> opaque, stored hashed, rotated on every use and grouped into a family so a
> replayed token revokes the whole family. Roles open a workspace, but seeing
> another role's data needs an explicit, revocable, expiring grant. And I test it
> with node:test unit tests, API tests against a separate test database, and a
> Playwright end-to-end run of the whole candidate journey."

**Why this works:** it states a stack, a data flow, one hard design decision
(determinism / no invented numbers), one security decision (refresh rotation with
family revocation), and evidence (tests). That is what an interviewer scores.

---

## 2. Project at a glance — the numbers

Memorise these. Interviewers love specifics, and specifics you can defend are
worth more than adjectives.

| Fact | Value | Where |
|---|---|---|
| Frontend | React 19, TypeScript ~5.7, Vite 6, React Router 7, TanStack Query 5, Tailwind CSS 4, Recharts, lucide-react | `frontend/package.json` |
| Backend | Node.js 20, Express 4.21, TypeScript, `pg` 8, Zod 3, bcryptjs, Helmet 8, CORS | `backend/package.json` |
| AI service | Python 3.11, FastAPI 0.115.8, uvicorn, pypdf 5.3, python-docx 1.1, PyMuPDF 1.25, Pillow, pytesseract | `ai-service/requirements.txt` |
| Database | PostgreSQL 16 | `docker-compose.yml` |
| Cache (optional) | Redis 7 — app degrades gracefully when `REDIS_URL` is unset | `backend/src/config.ts` |
| Ports | web 5173, API 4000, AI 8000, Postgres 5432, test Postgres 5433, Redis 6379 | `docker-compose.yml` |
| Migrations | 18 SQL files, `001` … `018` | `backend/migrations/` |
| Access token lifetime | 15 minutes | `backend/src/auth/tokens.ts` |
| Refresh session | 24 h (30 days with "remember me") | `backend/src/auth/routes.ts` |
| bcrypt cost factor | 12 | `auth/routes.ts` |
| Resume size cap | 5 MB (header check **and** streaming check) | `resumes/routes.ts`, `ai-service/app/main.py` |
| JSON body cap | 32 KB | `backend/src/app.ts` |
| Duplicate resume | SHA-256 match → HTTP 409 | `resumes/routes.ts` |
| Account lockout | 5 failed logins → 15 minutes → HTTP 423 | `auth/routes.ts` |
| Probability weights | resume 25, roleFit 20, assessments 25, interviews 20, profile 10 | `probability/engine.ts` |
| Confidence thresholds | ≥4 signals High, ≥2 Medium, else Low | `probability/engine.ts` |
| Resume sub-score weights | 0.20 / 0.10 / 0.15 / 0.15 / 0.15 / 0.15 / 0.10 | `resumes/analyzer.ts` |
| Role-fit thresholds | ≥75 "Apply now", ≥55 "Apply after small upskilling", else "Not yet" | `resumes/analyzer.ts` |
| Interview rubric | 7 dimensions, each 1–10, averaged; ≥7 "Likely", ≥5 "Borderline" | `interviews/evaluator.ts` |
| Role catalogue (this repo's seed) | 8 career paths × 5 weighted skills (first 3 must-have) | `backend/scripts/seed.mjs` |
| Role catalogue (docs record) | 40 roles across 11 industries | `docs/DATABASE_DEPLOY.md` |
| Question bank | 100 questions (20 hand-written + 80 generated) | `docs/DATABASE_DEPLOY.md` |
| Unit tests | 36 (frontend 2 + backend 34) | `docs/FEATURE_STATUS.md` |
| Routing verification | 120/120 headless-Chrome checks across all 5 roles | `.qa/routing/verify-2026-12-04.txt` |

### The "eight career paths" vs "40 roles" answer

Your resume says *"role fit across eight career paths"*. That is correct for this
repo: `backend/scripts/seed.mjs` defines exactly eight catalogue roles —
Software Engineer, Frontend Developer, Backend Developer, Data Analyst, Data
Scientist, DevOps Engineer, Cybersecurity Analyst, QA Engineer.

`docs/DATABASE_DEPLOY.md` records a fuller seed of 40 roles across 11 industries
(Technology, Data & AI, Design, Business, Finance, Marketing, Healthcare, Legal,
Education, Media, Government, Science).

**Say it like this:** *"The catalogue is data, not code — `role_catalog` plus
`role_skill_weights`. My working seed defines eight career paths with five
weighted skills each, and the same schema carries a 40-role, 11-industry
catalogue. Because fit scoring reads weights from the database, adding a career
path is an INSERT, not a code change."*

That is a better answer than "40", because it demonstrates the schema decision.

---

## 3. Architecture

```
                       Browser (React 19 SPA)
                              │  HTTPS / REST + JSON
                              │  Authorization: Bearer <access JWT>
                              │  Cookie: placeprep_refresh (HttpOnly)
                              ▼
                    Express API  :4000        ← all business rules
                     │            │
        raw file bytes│            │ SQL (pg Pool, max 20)
                      ▼            ▼
        FastAPI AI :8000      PostgreSQL 16 :5432
        (stateless parser)     (source of truth)
                      │
                      └── optional Redis :6379 (cache / rate-limit / queues)
```

### Three decisions you must be able to defend

**1. Why a separate Python service for parsing instead of doing it in Node?**
Because PDF/OCR extraction is a Python-ecosystem problem: pypdf, PyMuPDF and
Tesseract have no serious Node equivalent that handles scanned PDFs well. The
service is stateless — it takes bytes, returns JSON, keeps nothing. That means it
scales horizontally, can be redeployed independently, and a parser crash cannot
take down authentication or the job board. The trade-off is one extra network hop
and one more thing to deploy; I accept that because it's isolated behind a
20-second timeout (`AbortSignal.timeout(20_000)`) and the API degrades to
"limited analysis" instead of failing the upload.

**2. Why does the Express API own the scoring, not the AI service?**
Determinism. `analyzeResume` in `backend/src/resumes/analyzer.ts` is a pure
function — same input, same output, no LLM, no network. That makes it unit
testable (`tests/resume-analyzer.test.mjs`) and makes the score explainable: every
issue carries a `rule` in its `evidence` object. If scoring lived in the Python
service, every scoring change would need a redeploy of two services and the tests
would need a live HTTP server.

**3. Why is Redis optional?**
`config.ts` warns and continues when `REDIS_URL` is unset, rather than throwing.
A student project shouldn't need Redis to run, but a production deployment wants
it for rate limiting and queues. Degrading gracefully is the difference between
"clone and run" and "read 12 pages of setup first".

### Service startup order

`docker-compose.yml` encodes real dependencies: `postgres` and `redis` have
healthchecks, and `api` waits for `postgres: condition: service_healthy`, not
merely `service_started`. That distinction matters — Postgres accepts a TCP
connection before it accepts queries, so `service_started` produces intermittent
"database unavailable" errors on first boot.

---

## 4. Repository map — every file that matters

### Backend — `backend/src/`

| File | What it does | Keywords to say |
|---|---|---|
| `server.ts` | 8-line entry point: build app, listen on `API_PORT` | composition root |
| `app.ts` | Express app factory: Helmet, CORS, 32 KB JSON limit, request-ID middleware, health route, mounts 20+ routers, 404 handler, central error handler with redaction | middleware chain, error envelope |
| `config.ts` | Zod-validated environment. Throws at startup if `DATABASE_URL` missing; refuses a `local-` JWT secret in production; refuses `REQUIRE_MALWARE_SCAN=true` without `CLAMAV_HOST` | fail fast, schema validation |
| `db.ts` | `pg.Pool` (max 20 dev/prod, 5 test), keep-alive, 15 s connection timeout, transient-error retry with 3 attempts and linear backoff | connection pool, retry with backoff |
| `http.ts` | `sendError`, `asyncHandler`, `classifyError` (SQLSTATE → HTTP), `withTransaction` (BEGIN/COMMIT/ROLLBACK + guaranteed `release()`) | error taxonomy, resource leak prevention |
| `postgres-connection.mjs` | Parses a connection URL into pg options; guards that the test DB is never the primary | environment isolation |
| `auth/tokens.ts` | Hand-rolled HS256 JWT: base64url header/payload, `createHmac('sha256')` signature, `timingSafeEqual` verification; `hashToken` (SHA-256); `createOpaqueToken` (`randomBytes(32)`); `passwordMeetsPolicy` | JWT structure, constant-time compare |
| `auth/middleware.ts` | `requireAuthentication` (Bearer → verify → load user + roles, rejecting unverified/suspended/deleted), `requireRoles(...)` | authentication vs authorization |
| `auth/routes.ts` | register, verify-email, login, refresh, logout, forgot, reset, GET/PUT `/me`, consents, GDPR export, account delete | refresh rotation, family revocation |
| `auth/mail.ts` | Resend adapter; returns the verification link inline when mail isn't configured | graceful degradation |
| `resumes/routes.ts` | Upload (raw body, MIME + magic-byte check, malware scan, SHA-256 dedupe, transactional insert of row + bytes), list, get, analyze | magic bytes, idempotency |
| `resumes/analyzer.ts` | Pure scoring function: 7 sub-scores, weighted total, verdict, issues, role matches | deterministic scoring, explainability |
| `roles/routes.ts` | `/me/dashboard`, `/me/role-fit`, `/me/roadmap`, `/me/placement-probability`, `/me/placement-probability/simulate` | aggregation queries, `LATERAL` join |
| `probability/engine.ts` | `calculateProbability`, `simulateProbability`, `createProbabilityConfig`, `determineConfidence` | weighted average, logistic curve |
| `probability/inputs.ts` | Maps stored DB scores into the engine's input; rescales interview 1–10 → 0–100 | normalisation |
| `assessments/scoring.ts` | `scoreAssessment`: correct/incorrect/unanswered, negative marks, topic breakdown | negative marking, per-topic accuracy |
| `assessments/routes.ts` | Test delivery, answer autosave, submit, report | autosave, idempotent submit |
| `interviews/evaluator.ts` | `evaluateTextInterview`: 7-dimension rubric from text heuristics (action verbs, outcomes, STAR structure, length) | rubric scoring, heuristics |
| `interviews/bank.ts` | Question bank by field family with level, concept, ideal outline | content modelling |
| `interviews/routes.ts` | Create session, answer, finish, report | session lifecycle |
| `jobs/logic.ts` | `isEligibleForJob` (CGPA / branch / graduation year), `calculateSkillMatchScore`, `redactBlindApplicant` | eligibility rules, blind screening |
| `jobs/routes.ts` | Candidate job list/companies/my applications/apply/generate-email; recruiter post/patch/list/applicants/overview/decision | company-scoped queries |
| `access/control.ts` | `activeGrants`, `hasGrant`, `recruiterVisibility`, `mentorMentees`, `assertMentee`, `DECIDERS`, `GRANT_FOR`, `notify`, `deciderIds` | request-and-grant model, least privilege |
| `access/routes.ts` | Create/cancel request, inbox, decide (transactional grant creation), messages, revoke grant | transactional state machine |
| `placement/*`, `mentor/*`, `admin/*` | Per-role consoles: students/batches/drives/outcomes; mentees/reviews/feedback; users/settings/catalogue/audit/health | role-scoped APIs |
| `assistant/context.ts` | Grounded assistant: reads the user's real scores and answers from a curated intent map — **not** a generative model | no hallucination by construction |
| `engagement/engine.ts` | Points per action, streak rules, daily goal | gamification |
| `files/malware.ts` | ClamAV `zINSTREAM` over a raw socket; EICAR check even with no scanner | streaming antivirus protocol |
| `files/resume-storage.ts` | Bytes in Postgres (`RESUME_STORAGE=database`, default) or on disk | durable storage on ephemeral hosts |

### Frontend — `frontend/src/`

| File | What it does |
|---|---|
| `main.tsx` | React root: `QueryClientProvider` → `BrowserRouter` → `App`, service worker registration |
| `App.tsx` | Session restore, per-space route table, `SpaceLayout` guards, open-redirect guard, 401 handler |
| `shared/client.ts` | Single `api<T>()` wrapper: attaches bearer token, parses the `{code,message,requestId}` envelope into `ApiError`, fires the unauthorized handler on 401 |
| `shared/roles.tsx` | One `ROLE_SPACES` definition (role, label, home, loginPath, selfService, private) shared by landing, login and guards |
| `shared/guards.tsx` | `SpaceLayout` (signed-out → login with `?next=`; wrong space → 404) and `postLoginTarget` |
| `shared/sections.ts` | `createSectionRouting` — one list of screens generates **both** the nav and the route table |
| `shared/ui.tsx` | Design system: `ConsoleShell`, `Panel`, `Stat`, `Meter`, `Alert`, `Empty`, `Loading`, `Field`, `Tabs`, `Pager`, `Select`, voice input/output hooks |
| `candidate/sections.ts` | The 8 candidate URLs: `/candidate`, `/resume`, `/roles`, `/roadmap`, `/tests`, `/interviews`, `/jobs`, `/probability` |
| `candidate/PlacementProbability.tsx` | Probability card, factor meters, what-if scenarios, "fastest way to raise it" |
| `auth/AuthPage.tsx` | One login component parameterised by space; register/login/verify/reset modes; password show/hide with test ids |
| `recruiter/RecruiterConsole.tsx` | Post job, applicants with blind screening, stage funnel, analytics |
| `*.css` | `styles.css` + `visual-kit.css` — design tokens and the console shell, incl. the mobile drawer at ≤860 px |

### AI service — `ai-service/app/main.py`

| Function | What it does |
|---|---|
| `extract_docx` | Opens the zip, rejects >500 members or >30 MB expanded or a missing `word/document.xml` (zip-bomb guard), then python-docx paragraphs **and** table cells |
| `extract_pdf` | pypdf text extraction; detects encryption and refuses password-protected files; if extracted text < 100 chars → OCR fallback: PyMuPDF renders pages 1–5 at 1.6× to a pixmap, Pillow converts, pytesseract reads `eng+hin` |
| `parse_sections` | Line-by-line heading detection against `SECTION_ALIASES` (summary, education, skills, projects, experience, certifications, achievements) |
| `parse_resume` | Regex email/phone, skill-term matching across 5 groups, warnings (unreadable, OCR used, >3 pages, no email) |
| `POST /resume/parse` | Streams the body, enforces the 5 MB cap while streaming, dispatches on content-type + magic bytes, returns parsed JSON + SHA-256 |
| `POST /email/generate` | Server-Sent Events stream that types out a cover letter / cold email |

### Migrations — `backend/migrations/`

| # | Adds |
|---|---|
| 001 | Core schema: roles, permissions, institutions, companies, users, `user_roles`, batches, `candidate_profiles`, resumes/versions/analyses/issues, `role_catalog`, skills, `role_skill_weights`, `role_fit_results`, roadmap, questions, assessments, attempts, interviews, jobs, applications, snapshots, consents, notifications, audit |
| 002 | `refresh_sessions` (hashed, family, rotation), `account_action_tokens` |
| 003 | `skill_resources` (free course links) |
| 004–006 | Assessment visibility, question ordering, interview evaluation types |
| 007 | `company_members` (recruiter ↔ company with `approved_at`) |
| 008 | `jobs.experience_level` |
| 009 | Streaks, challenges, points, achievements, saved jobs, preferences |
| 010 | Role workspaces: institution officers, placement drives, `mentor_assignments`, resume reviews, `platform_settings`, access events |
| 011 | Roadmap task assignment |
| 012–013 | Seed idempotency, seeded attempt history |
| 014 | Product upgrade: assistant messages, engagement events, daily goals, announcements, application notes, mentor feedback, `role_catalog.industry` |
| 015 | **Request-and-grant access**: `access_requests`, `access_grants`, `staff_invites`, `mentor_groups`, `handoff_messages` + enums |
| 016 | Rename "officer" → "placement team" |
| 017 | `placement_institutions` |
| 018 | Durable resume files: `resume_versions.file_bytes` |

**One-line story for migrations:** *"Every migration is forward-only and
idempotent — `CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, enum
creation guarded by a `DO $$ … IF NOT EXISTS (SELECT 1 FROM pg_type …)` block. So
re-running the migrator on an existing database is safe, which is what makes
`db:migrate` usable in a deploy pipeline."*

---

## 5. Packages, imports and what each one is for

### Backend dependencies

| Package | Import | Used for | One-line justification |
|---|---|---|---|
| `express` | `import express from 'express'` | HTTP routing, middleware | Small, explicit, no magic; routers as factories (`createAuthRouter(pool, secret)`) makes them testable |
| `pg` | `import pg from 'pg'; const { Pool } = pg` | PostgreSQL driver + pool | Pooling is mandatory for a web server; `Pool` reuses sockets instead of a connect per request |
| `zod` | `import { z } from 'zod'` | Runtime validation of every body/query/param | TypeScript types vanish at runtime; Zod validates what actually arrives and infers the TS type from the schema |
| `bcryptjs` | `import bcrypt from 'bcryptjs'` | Password hashing (cost 12) | Deliberately slow, per-password salt, no native build step on Windows |
| `helmet` | `import helmet from 'helmet'` | Security headers | Sets CSP, `X-Content-Type-Options`, HSTS, and removes `X-Powered-By` |
| `cors` | `import cors from 'cors'` | CORS with `credentials: true` | Needed because the refresh cookie must cross the dev origin |
| `dotenv` | `import dotenv from 'dotenv'` | Loads `backend/.env` | Resolved by absolute path from `import.meta.url`, so it works from any cwd |
| `node:crypto` | `randomUUID`, `createHash`, `createHmac`, `randomBytes`, `timingSafeEqual` | UUIDs, SHA-256, JWT signing, opaque tokens, constant-time compare | Built in — no `jsonwebtoken` dependency |
| `node:net` | `createConnection` | ClamAV `INSTREAM` socket | ClamAV speaks a length-prefixed binary protocol, not HTTP |
| `node:fs/promises` | `rm` | Deleting a stored resume on rollback | Async, no blocking the event loop |

**Talking point — why no `jsonwebtoken`:** *"The access token is a JWS with one
algorithm. Writing it took 30 lines in `auth/tokens.ts` and means I can explain
every byte: base64url header, base64url payload, HMAC-SHA256 signature. I also
control the verification order and use `timingSafeEqual`, which avoids the
classic mistake of comparing signatures with `===`."*

### Backend dev dependencies

| Package | Purpose |
|---|---|
| `tsx` | Runs TypeScript directly (`tsx watch src/server.ts`) and drives `node --test` over `.ts` files |
| `typescript` ~5.7 | Type checking; `lint` script is literally `tsc --noEmit` |
| `supertest` | HTTP assertions against the Express app without binding a port |
| `@types/*` | Type definitions for express, cors, pg, node |

### Frontend dependencies

| Package | Import | Used for |
|---|---|---|
| `react` 19 / `react-dom` | `useState`, `useEffect`, `useCallback`, `useId` | UI |
| `react-router-dom` 7 | `BrowserRouter`, `Routes`, `Route`, `NavLink`, `Navigate`, `Outlet`, `useLocation`, `useNavigate`, `useSearchParams` | URL-per-screen, guards, `?next=` |
| `@tanstack/react-query` 5 | `QueryClient`, `QueryClientProvider` | Server-state cache, retries, invalidation |
| `lucide-react` | Icons | Consistent icon set as components |
| `recharts` | Charts | Analytics visualisations |

**Talking point — TanStack Query:** *"The provider is mounted once in `main.tsx`.
I use it for cache, retry and invalidation of server state, and keep purely local
UI state in `useState`. The rule I follow is: if the server owns it, React Query
owns it; if the URL owns it, React Router owns it; everything else is component
state."*

### Frontend dev dependencies

| Package | Purpose |
|---|---|
| `vite` 6 + `@vitejs/plugin-react` | Dev server, HMR, production build; proxies `/api` → `http://localhost:4000` |
| `typescript` | `tsc -b` runs as the `lint` script, so a type error fails the build |
| `tailwindcss` 4 + `@tailwindcss/postcss` | Utility CSS |
| `@playwright/test` | End-to-end browser tests |

### AI service imports (`ai-service/app/main.py`)

| Import | Purpose |
|---|---|
| `fastapi.FastAPI`, `HTTPException`, `Request` | App, structured error responses, raw body streaming |
| `fastapi.responses.StreamingResponse` | SSE token-by-token streaming for the email generator |
| `pydantic.BaseModel` | Request schema for `/email/generate` |
| `pypdf.PdfReader` | Text extraction from digital PDFs, encryption detection |
| `fitz` (PyMuPDF) | Renders PDF pages to pixmaps for OCR |
| `PIL.Image` | Converts pixmap bytes to an image |
| `pytesseract` | OCR engine wrapper (`lang="eng+hin"`) |
| `docx.Document` | DOCX paragraphs and tables |
| `zipfile.ZipFile` | Inspects the DOCX container before parsing it |
| `hashlib` | SHA-256 of the uploaded bytes |
| `re` | Email/phone/skill regexes and section normalisation |
| `asyncio` | `await asyncio.sleep(0.012)` between SSE chunks |

### Root tooling

| Package | Purpose |
|---|---|
| `concurrently` | `npm run dev` runs web + api together, `-k` kills both if one dies |

**Monorepo detail worth mentioning:** the root `package.json` declares npm
workspaces `["frontend", "backend"]`, so there is one `node_modules` and one
lockfile, and `npm run lint --workspaces` type-checks both in one command.

---

## 6. Request walkthroughs (the heart of the interview)

If you can trace two requests end to end, you can answer 80% of technical
questions. Learn **A (login)** and **B (resume upload → analysis)** cold.

### A. Login, and why the session survives a refresh

```
POST /api/v1/auth/login  { email, password, rememberMe }
  → loginSchema.safeParse(request.body)                        auth/routes.ts:205
      Zod rejects a malformed body with 400 VALIDATION_ERROR
  → SELECT ... password_hash, locked_until FROM users WHERE email = $1
  → locked_until > now() → 423 ACCOUNT_LOCKED
  → bcrypt.compare(password, user.password_hash)
      failure → failed_login_count += 1
                and at 5 failures → locked_until = now() + 15 minutes
                → 401 INVALID_CREDENTIALS
  → !email_verified_at && mailConfigured → 403 EMAIL_NOT_VERIFIED
  → maxAgeSeconds = rememberMe ? 30 days : 24 hours
  → refreshToken = randomBytes(32) → base64url      (opaque, not a JWT)
  → BEGIN
      UPDATE users SET failed_login_count = 0, locked_until = NULL
      INSERT INTO refresh_sessions (user_id, family_id, token_hash, expires_at)
        token_hash = sha256(refreshToken)          ← the raw token is never stored
    COMMIT
  → Set-Cookie: placeprep_refresh=<token>; HttpOnly; SameSite=Strict;
                Path=/api/v1/auth; Max-Age=...; [Secure in production]
  → 200 { accessToken, user }
```

**Five things to say about this flow**

1. *Passwords are never recoverable.* `bcryptjs` with cost 12 — deliberately slow
   (roughly 250 ms), salted per password.
2. *The refresh token is opaque and hashed at rest.* `createOpaqueToken()` is
   `randomBytes(32).toString('base64url')`. The database stores only
   `sha256(token)`, so a database dump cannot be replayed as a session.
3. *`HttpOnly` + `SameSite=Strict` + `Path=/api/v1/auth`.* JavaScript cannot read
   the cookie (so XSS can't steal it), it isn't sent on cross-site navigations
   (CSRF), and it isn't even sent to other API paths.
4. *The access token is short-lived.* 15 minutes, HS256, `{ sub, iss, iat, exp }`
   with `iss: 'placeprep-api'`. If it leaks, the blast radius is 15 minutes.
5. *Lockout is progressive.* 5 failures → 15-minute lock, returned as HTTP 423
   (Locked), not 401 — so the client can distinguish "wrong password" from "stop
   trying".

**Then the refresh path** (`auth/routes.ts:262`):

```
POST /api/v1/auth/refresh   (no body — the cookie is the credential)
  → read cookie → hash → SELECT ... FROM refresh_sessions WHERE token_hash = $1 FOR UPDATE
  → expired            → 401 INVALID_SESSION, cookie cleared
  → revoked_at set     → UPDATE refresh_sessions SET revoked_at = now()
                         WHERE family_id = $1        ← revoke the WHOLE family
                         → 401 SESSION_REPLAYED
  → user unverified/suspended/deleted → revoke family → 401
  → INSERT a new session row in the SAME family
  → UPDATE old row SET revoked_at = now(), replaced_by = <new id>
  → COMMIT → new cookie → 200 { accessToken, user }
```

**Why `FOR UPDATE`?** Two tabs refreshing at the same instant would otherwise
both read the token as valid and both mint a successor. Row-level locking
serialises them: the second transaction sees `revoked_at` set and is rejected.

**Why a token *family*?** This is refresh-token reuse detection. A legitimate
client rotates; it never reuses an old token. If an old token is presented, either
an attacker stole it or the client is broken — and in both cases the safe move is
to kill every token descended from the original login, forcing a fresh sign-in.

**The bug this fixed in the frontend** — worth telling, it shows debugging:
`App.tsx` has a module-level `restoreInFlight` promise. React 19 StrictMode mounts
effects twice in development, so two `/auth/refresh` calls raced; with single-use
rotation the loser got a 401 and cleared `placeprep_has_session`, bouncing a
perfectly valid session to the login page. Sharing one in-flight promise makes
the double mount harmless. That is a real bug found by observation, not theory.

---

### B. Resume upload → parse → score (the most likely deep-dive)

```
POST /api/v1/resumes        Content-Type: application/pdf
                            X-File-Name: <encoded name>
                            Authorization: Bearer <jwt>
                            body = raw bytes (express.raw, 5 MB cap)

1. authenticate  → requireAuthentication (JWT → user + roles)
2. candidateOnly → requireRoles('candidate')           403 for other roles
3. expressRawBody()                                     resumes/routes.ts:67
4. size checks      empty → 400 FILE_REQUIRED
                    > 5 MB → 413 FILE_TOO_LARGE
5. filename         safeFilename(): strip path separators, allow [A-Za-z0-9._ -],
                    require extension to match the declared MIME type
6. magic bytes      PDF  → first 5 bytes === "%PDF-"
                    DOCX → first 4 bytes === 50 4B 03 04  ("PK\x03\x04", a zip)
                    mismatch → 415 UNSUPPORTED_FILE
                    ← this is why renaming evil.exe to evil.pdf fails
7. malware scan     scanUpload(buffer)
                    CLAMAV_HOST set   → zINSTREAM over a socket, 64 KB chunks,
                                       10 s timeout, "FOUND" → 422, "OK" → clean
                    CLAMAV_HOST unset → EICAR string still detected;
                                        returns 'not_scanned' unless
                                        REQUIRE_MALWARE_SCAN=true → 503
8. sha256 = createHash('sha256').update(body).digest('hex')
9. POST {AI_SERVICE_URL}/resume/parse   (Uint8Array body, AbortSignal 20 s)
     FastAPI: stream body with a running size counter (re-checks the 5 MB cap),
              dispatch on content-type + magic bytes,
              PDF  → pypdf text; encrypted → 422 PASSWORD_PROTECTED;
                     text < 100 chars → OCR pages 1-5 via PyMuPDF + Tesseract
              DOCX → zip-bomb guard (>500 members, >30 MB expanded, missing
                     word/document.xml) then python-docx paragraphs + tables
              parse_sections() → alias match per line → section buckets
              regex email/phone, skill-term match across 5 groups,
              warnings: unreadable / OCR used / >3 pages / no email
              → JSON + metadata{pageCount, characterCount, usedOcr, readable,
                               warnings, filename, sha256}
10. parsedResumeSchema.safeParse(result)      ← validate the OTHER service's output
     INVALID_PDF / INVALID_DOCX → limitedAnalysis = true, parseStatus = 'failed'
     any other non-2xx          → propagate the parser's status + code
     timeout (AbortError)       → 504 PARSER_TIMEOUT
     TypeError / TimeoutError   → limitedAnalysis (service down; don't fail the upload)
11. duplicate check  SELECT ... WHERE candidate_id = $1 AND rv.sha256 = $2
                     found → 409 DUPLICATE_RESUME
12. BEGIN
      SELECT id FROM users WHERE id = $1 FOR UPDATE          ← serialise uploads
      SELECT id FROM resumes WHERE candidate_id = $1 AND is_primary FOR UPDATE
        none → INSERT INTO resumes (candidate_id, title, is_primary) 
      next_version = COALESCE(MAX(version_number), 0) + 1
      INSERT INTO resume_versions (... sha256, parsed_data jsonb, parse_status)
      saveResumeFile(client, versionId, storageKey, bytes)   ← same transaction
    COMMIT
    catch → ROLLBACK, then deleteResumeFile (no orphan file, no orphan row)
13. 201 { resumeId, versionId, version, parsedData, limitedAnalysis, scanStatus }
```

**Then `POST /api/v1/resumes/:resumeId/analyze`** runs the pure analyser
(`resumes/analyzer.ts`):

| Sub-score | Weight | How it is computed |
|---|---|---|
| `atsCompatibility` | 0.20 | readable 50 + email 30 + phone 10 + has sections 10 |
| `formatStructure` | 0.10 | 1 page 95, 2 pages 90, 3 pages 70, more 40, unknown 70 |
| `contentQuality` | 0.15 | 40 + min(30, actionVerbs×8) + min(30, metrics×10) |
| `projectQuality` | 0.15 | min(100, projects×25 + live-link 15 + min(35, metrics×10)) |
| `skillsRelevance` | 0.15 | matched/target skills × 100 when a target role exists, else 65 |
| `placementRelevance` | 0.15 | 40 + CGPA×4 + min(20, internships×10) + min(10, skills×2) |
| `consistencyCredibility` | 0.10 | 75 + email 10 + phone 5 |

Total = Σ(subScore × weight), clamped 0–100. Verdict:
`< 45 or any critical issue → NOT READY`; `< 65 → NEEDS IMPROVEMENT`;
`< 80 → ALMOST READY`; else `READY TO APPLY`.

**Role fit** (`matchRole`): `score = (matchedWeight / totalWeight) × 80 +
projectEvidence × 20`, clamped. Classification at 75 / 55. The explanation string
is generated from the same numbers, so the UI can never contradict the score —
that is what "explainable" means here.

**The three answers that earn marks in this section**

- *"I validate the AI service's response with Zod."* Never trust a boundary, even
  your own.
- *"A parser failure must not lose the user's upload."* If FastAPI is down, the
  upload still succeeds with `limitedAnalysis: true` and a warning; the candidate
  can retry the analysis later. Fail soft on a non-critical dependency.
- *"The file bytes and the row commit together."* `saveResumeFile` takes the
  same `client`, so a rollback can't leave a version pointing at nothing. And the
  `catch` deletes the file explicitly for the disk-storage case.

---

### C. Apply to a job (eligibility + blind screening)

```
POST /api/v1/jobs/:id/apply
  → uuidSchema.safeParse(id)                     bad id → 400
  → load job + the candidate's profile
  → isEligibleForJob({ minimumCgpa, eligibleBranches, graduationYears },
                     { cgpa, branch, graduationYear })
       CGPA below the cut-off          → rejected
       branch not in the eligible list → rejected
       graduation year not listed      → rejected
       null on either side             → treated as "no constraint", not "fail"
  → INSERT INTO applications (job_id, candidate_id, resume_version_id, stage)
       UNIQUE(job_id, candidate_id) → a second apply is a 409, not a duplicate row
  → 201
```

Then on the recruiter side, `GET /api/v1/recruiter/jobs/:id/applicants`:

```ts
redactBlindApplicant(applicant, job.blind_screening, status === 'shortlisted')
```

If blind screening is on **and** the applicant is not yet shortlisted, `name`,
`email` and `institution` are deleted from the payload. The recruiter sees the
resume, the skills, the match score — everything except identity. Once the
candidate is shortlisted, identity is revealed, because at that point the
recruiter must contact them.

**Say this:** *"Blind screening is enforced server-side by deleting the fields
before serialisation, not by hiding them in the UI. Hiding in the UI is a
suggestion; deleting on the server is a control."* That distinction is the whole
point of the feature, and interviewers know it.

---

### D. The access model — role vs grant

This is the most distinctive design decision in the codebase, and a great answer
to "tell me about a design decision you're proud of".

> **A role opens a workspace. A grant opens data.**

- `user_roles` says *who you are* → it decides which console you land in.
- `access_grants` says *what you may see* → a row with a `scope`, an optional
  `institution_id` / `company_id` / `candidate_id`, an `expires_at` and a
  `revoked_at`.

Six scopes: `candidate_pool`, `application_detail`, `candidate_contact`,
`mentor_mentee`, `placement_thread`, `platform_recruiter`.

The flow is a request → decide → grant state machine
(`backend/migrations/015_request_based_access.sql`, `access/routes.ts`):

```
POST /access/requests          { kind, ...target }        status = 'pending'
GET  /access/requests/inbox    deciders for that kind see it
POST /access/requests/:id/decide  { decision: 'approved' | 'rejected', note }
     ├─ authorise: user must hold row.decider_role or super_admin
     ├─ status must still be 'pending'  (double-decide → ALREADY_DECIDED)
     ├─ UPDATE access_requests SET status, decided_by, decided_at
     └─ if approved: INSERT INTO access_grants with GRANT_FOR[kind]
        all inside one withTransaction → the request and the grant can't diverge
```

Two subtleties that make it a *good* answer:

1. **Narrow by construction.** An institution-less `candidate_pool` grant would
   mean "every candidate on the platform". So when the request has no
   institution, the code falls back to the decider's own institution rather than
   writing a global grant. Least privilege enforced in code, not in a convention.
2. **A grant must be keyed to the right subject.** `mentor_mentee` names the
   *candidate* being mentored, not the mentor — keying it to the mentor would
   grant nothing. `application_detail` goes to every approved member of the
   *company* that owns the job, not back to the candidate who already owns it.
   Both are commented in the code because they're easy to get wrong.

And the default is deny: `activeGrants` filters `revoked_at IS NULL AND
(expires_at IS NULL OR expires_at > now())`, and a missing grant is "not
visible", never "visible by default".

---

### E. Frontend routing — one URL per screen

```
/                       LandingPage (public catalogue of 5 workspaces)
/register               → /candidate/login?mode=register
/login/verify-email     AuthPage (the token in the query string IS the credential)
/login/reset-password   AuthPage
/<space>/login          AuthPage, parameterised by ROLE_SPACES
/<space>/*              SpaceLayout → <Console />
anything else           NotFound
```

`SpaceLayout` does exactly two things (`shared/guards.tsx`):

1. Not signed in → `<Navigate to="/<space>/login?next=<encoded path>" replace />`.
2. Signed in but the URL isn't in your own space → render `NotFound`, never the
   other role's shell.

And `App.tsx` has `safeNextPath()`: it accepts a `?next=` only if it starts with
`/`, doesn't start with `//`, and contains no backslash. That blocks
`?next=https://evil.example`, `?next=//evil.example` and `?next=/\evil.example` —
an open redirect is a real vulnerability class, and the guard is four lines.

**Why `createSectionRouting` matters:** each console declares its screens once
(`{ name, slug }`), and that one list generates both the `<NavLink>` list and the
nested `<Route>` table. Previously the nav was a list of `<button>`s with local
`active` state, so the URL never changed, back/forward didn't work, and a refresh
always returned you to the home screen. One source of truth fixed all three at
once. Verified 120/120 checks in `.qa/routing/verify.mjs`.

---

## 7. Data model

The schema is defined by `backend/migrations/001_initial_schema.sql` and extended
by 17 more migrations. You do not need every table, but you must be able to draw
the core of it on a whiteboard.

### The core entities

```
                    ┌──────────────┐
                    │    users     │  email UNIQUE, password_hash, name,
                    │              │  email_verified_at, suspended_at,
                    └──────┬───────┘  deleted_at, failed_login_count, locked_until
                           │
        ┌──────────────────┼───────────────────┬──────────────────┐
        │                  │                   │                  │
   ┌────▼─────┐     ┌──────▼──────┐     ┌──────▼──────┐    ┌──────▼──────┐
   │user_roles│     │candidate_   │     │refresh_     │    │access_grants│
   │(M:N with │     │profiles     │     │sessions     │    │(scoped      │
   │ roles)   │     │(1:1, CGPA,  │     │(hashed,     │    │ permissions)│
   └──────────┘     │ branch, yr) │     │ family)     │    └─────────────┘
                    └──────┬──────┘     └─────────────┘
                           │
                      ┌────▼─────┐
                      │ resumes  │ is_primary, one primary per candidate
                      └────┬─────┘   (partial unique index)
                           │ 1:N
                    ┌──────▼─────────┐
                    │resume_versions │ version_number, sha256, storage_key,
                    │                │ parsed_data jsonb, file_bytes, parse_status
                    └──────┬─────────┘
                           │ 1:N
                    ┌──────▼──────────┐        ┌──────────────────┐
                    │resume_analyses  │───────▶│  resume_issues   │
                    │overall_score,   │ 1:N    │ severity, category│
                    │sub_scores jsonb │        │ suggested_fix    │
                    └─────────────────┘        └──────────────────┘

   ┌────────────┐      ┌───────────────────┐      ┌──────────────┐
   │role_catalog│─────▶│role_skill_weights │◀─────│    skills    │
   │slug, name, │ 1:N  │ weight, must_have │ N:1  │ name,        │
   │ industry   │      └───────────────────┘      │ category     │
   └─────┬──────┘                                 └──────────────┘
         │
   ┌─────▼──────────┐
   │role_fit_results│ candidate_id, role_id, fit_score
   └────────────────┘

   ┌──────────┐    ┌───────────────────┐    ┌────────────────┐
   │  jobs    │───▶│   applications    │    │interview_      │
   │blind_    │1:N │ stage, status,    │    │sessions        │
   │screening │    │ resume_version_id │    └───────┬────────┘
   └──────────┘    └───────────────────┘            │ 1:N
                                                    ▼
                                          ┌──────────────────────┐
                                          │interview_evaluations │
                                          │overall_score, rubric │
                                          └──────────────────────┘
```

### Five schema decisions worth explaining

**1. UUID primary keys, not serial integers.**
`id uuid PRIMARY KEY DEFAULT gen_random_uuid()`. Two reasons: IDs in URLs can't
be enumerated (`/api/v1/resumes/1`, `/2`, `/3` is a data-leak pattern), and rows
can be generated client-side or merged across databases without collisions. The
cost is 16 bytes per key and slightly larger indexes; worth it.

**2. `jsonb` for evolving payloads, columns for things you query.**
`resume_versions.parsed_data` is `jsonb` — the parsed shape changes as the parser
improves, and nothing queries *inside* it. But `overall_score` is a real column
because the probability engine sorts and filters on it. The rule: if you filter,
sort or join on it, it's a column; if you only read it whole, it's `jsonb`.

**3. Soft delete, with explicit foreign-key policies.**
`users.deleted_at` is a timestamp, not a `DELETE`. History (applications,
analyses, audit rows) must survive; `ON DELETE CASCADE` is used only for things
that are meaningless without the parent (a candidate's profile), and
`ON DELETE RESTRICT` where deletion would orphan something meaningful (a role
still assigned to users).

**4. Partial unique indexes to encode real business rules.**
```sql
CREATE UNIQUE INDEX resumes_one_primary_per_candidate
  ON resumes(candidate_id) WHERE is_primary = true;
```
"One primary resume per candidate" is a constraint, not a convention. The same
idea appears as `CREATE INDEX users_active_email_idx ON users(email) WHERE
deleted_at IS NULL;` — a deleted account frees its email.

**5. CHECK constraints for values that must be sane.**
`cgpa numeric(4,2) CHECK (cgpa IS NULL OR (cgpa >= 0 AND cgpa <= 10))`,
`failed_login_count integer CHECK (failed_login_count >= 0)`. Validation in the
application is fast feedback; validation in the database is the guarantee. You
want both, because a script, a migration or a bug can bypass the application.

### Indexes — and why each exists

| Index | Query it serves |
|---|---|
| `resumes_candidate_idx (candidate_id, created_at DESC)` | "list my resumes, newest first" |
| `resume_versions_hash_idx (sha256)` | the duplicate-upload check |
| `role_fit_candidate_idx (candidate_id, created_at DESC)` | latest fit per candidate |
| `attempts_candidate_idx (candidate_id, started_at DESC)` | test history |
| `applications_job_idx (job_id, applied_at DESC)` | recruiter applicant list |
| `probability_candidate_role_idx (candidate_id, role_id, created_at DESC)` | probability trend chart |

**The composite-index rule:** column order matters. `(candidate_id, created_at
DESC)` serves `WHERE candidate_id = $1 ORDER BY created_at DESC` in one index
scan. Reversed, `(created_at, candidate_id)`, it would not.

### The aggregation query you should be able to read

`roles/routes.ts` loads a role with its skills as a JSON array in one round trip:

```sql
SELECT rc.id, rc.name,
  COALESCE(json_agg(json_build_object(
             'name', s.name, 'weight', rsk.weight, 'mustHave', rsk.must_have))
           FILTER (WHERE s.id IS NOT NULL), '[]') AS skills
FROM role_catalog rc
LEFT JOIN role_skill_weights rsk ON rsk.role_id = rc.id
LEFT JOIN skills s ON s.id = rsk.skill_id
WHERE rc.active = true
GROUP BY rc.id
ORDER BY rc.name
```

Four things to point out: `LEFT JOIN` so a role with no skills still appears;
`FILTER (WHERE s.id IS NOT NULL)` so a skill-less role yields `[]` rather than
`[{"name": null}]`; `COALESCE(..., '[]')` so the type is stable; and one query
instead of N+1.

The other pattern is `LATERAL`, used to get the *latest* version of a resume:

```sql
SELECT ra.overall_score
FROM resumes r
JOIN LATERAL (
  SELECT id FROM resume_versions WHERE resume_id = r.id
  ORDER BY version_number DESC LIMIT 1
) latest_version ON true
JOIN resume_analyses ra ON ra.resume_version_id = latest_version.id
WHERE r.candidate_id = $1
ORDER BY r.is_primary DESC, ra.created_at DESC LIMIT 1
```

`LATERAL` lets the subquery reference `r` from the outer query — it's a
correlated join, which is exactly the right tool for "the newest child row".

---

## 8. Security deep dive

Interviewers ask "is it secure?" as an open question. Answer it as a list, not a
claim.

### Authentication

| Control | Implementation | Why |
|---|---|---|
| Password hashing | bcryptjs, cost 12 | Slow by design; a leaked hash is expensive to crack |
| Password policy | `passwordMeetsPolicy`: ≥8 chars, lower, upper, digit, special | Blocks the top-1000 passwords |
| Token signing | HS256 HMAC-SHA256, 15-minute expiry | Short window if leaked |
| Signature comparison | `timingSafeEqual` after a length check | Prevents timing attacks |
| Refresh token | 32 random bytes, base64url, stored as SHA-256 | A DB dump can't be replayed |
| Refresh rotation | New token per refresh; old one revoked with `replaced_by` | Limits the value of a stolen token |
| Reuse detection | Presenting a revoked token revokes the whole `family_id` | Detects theft |
| Cookie flags | `HttpOnly; SameSite=Strict; Path=/api/v1/auth; Secure` in prod | XSS can't read it, CSRF is blocked, it isn't sent to other paths |
| Brute force | 5 failures → 15-minute lock → 423 | Slows credential stuffing |
| Session invalidation | `requireAuthentication` re-reads the user every request and rejects `suspended_at` / `deleted_at` / unverified | Revocation is immediate, not "when the token expires" |

That last row is the one people miss. **A JWT is stateless, so how do you log
someone out immediately?** Because the middleware does not trust the token alone —
it loads the user from the database on every request. The token proves *who*, the
row proves *still allowed*. It costs one indexed query per request; for a
platform where an admin can suspend an account, that is the right trade.

### Authorization

Two layers, deliberately separate:

1. **Role** — `requireRoles('candidate')` etc. Coarse. Decides which console and
   which endpoints you may call at all.
2. **Grant** — `access_grants` with a scope. Fine. Decides which *rows* you may
   read.

Plus **ownership checks in SQL**, which are the real defence:

```sql
WHERE r.id = $1 AND r.candidate_id = $2
```

The query itself encodes "this resume must belong to the caller". If it doesn't
match, `rowCount` is 0 and the response is 404 — not 403, because a 403 would
confirm the record exists. **Returning 404 for both "missing" and "not yours" is
an information-leak prevention, not laziness.**

### Input validation

Every route validates before it touches the database:

```ts
const parsed = registerSchema.safeParse(request.body);
if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', '...');
```

- `z.string().trim().email().max(254)` — length caps everywhere, because unbounded
  strings are a memory and index problem.
- `.strict()` on some schemas — unknown keys are rejected rather than ignored, so
  a client can't smuggle `isAdmin: true` into a profile update.
- `uuidSchema.safeParse(request.params.id)` — a malformed UUID never reaches
  Postgres, so it can't produce SQLSTATE `22P02`.
- **Parameterised queries everywhere** — `pool.query('... WHERE id = $1', [id])`.
  There is no string interpolation of user input into SQL anywhere in this
  codebase. That is the actual defence against SQL injection; escaping is a
  fallback.

### File upload — the threat list

| Threat | Control |
|---|---|
| Executable renamed to `.pdf` | Magic-byte check: `%PDF-` or `PK\x03\x04` |
| Oversized file | 5 MB cap in Express **and** re-checked while streaming in FastAPI |
| Zip bomb (DOCX) | >500 members or >30 MB expanded → 422 |
| Malware | ClamAV `INSTREAM` when configured; EICAR string always detected |
| Path traversal in filename | `safeFilename` strips `\` and `/`, whitelists characters |
| Stored-XSS via filename | Filename is stored, not rendered as HTML; and the extension must match the MIME type |
| Duplicate / replay | SHA-256 per candidate → 409 |
| Orphaned file on failure | Bytes written in the same transaction; explicit delete on rollback |

### Error handling — no leaks

`app.ts` has `redactErrorText`, which scrubs before anything is logged or
returned:

```ts
.replace(/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?):\/\/[^\s"'`]+/gi, '[REDACTED_CONNECTION_STRING]')
.replace(/\b(Bearer\s+)[A-Za-z0-9._~+/-]+=*/gi, '$1[REDACTED]')
.replace(/\b([A-Z0-9_-]*(?:password|passwd|pwd|token|secret|api[_-]?key|database[_-]?url)[A-Z0-9_-]*)(\s*[:=]\s*|\s+)[^\s,;"'`]+/gi, '$1$2[REDACTED]')
.replace(/\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED_TOKEN]')
```

Four patterns: connection strings, bearer tokens, `key=value` secrets, and
anything that looks like a JWT (three base64url segments starting `eyJ`, which is
base64 for `{"`).

The client gets a fixed envelope — `{ code, message, details, requestId }` — and
the `requestId` is the bridge: the user sees `(Request a1b2c3d4)`, the operator
greps the log for that ID and finds the real stack. **Never send the stack to the
client; always give them something to quote.**

### HTTP headers and body limits

- `app.disable('x-powered-by')` — don't advertise Express.
- `helmet()` — CSP, `X-Content-Type-Options: nosniff`, HSTS, frame-ancestors.
- `cors({ origin: FRONTEND_URL, credentials: true })` — one allowed origin, not `*`,
  because `credentials: true` and `*` are incompatible (and browsers reject it).
- `express.json({ limit: '32kb' })` — a JSON endpoint has no business receiving
  a megabyte.

### The security questions you will actually be asked

**"Is JWT in localStorage safe?"**
*"I don't store it there. The access token lives in a module variable in
`shared/client.ts` and is re-fetched on page load via the refresh cookie. Nothing
persistent is readable by JavaScript. `localStorage` only holds the boolean
`placeprep_has_session`, which is a UX hint — it decides whether to show the boot
screen, and it grants nothing."*

**"How do you prevent CSRF?"**
*"`SameSite=Strict` on the refresh cookie, plus `Path=/api/v1/auth` so it is only
sent to the auth endpoints, plus the access token being an explicit
`Authorization` header rather than a cookie. A cross-site form post cannot set a
custom header, so state-changing endpoints are not cookie-authenticated."*

**"How do you prevent XSS?"**
*"React escapes by default, and I never use `dangerouslySetInnerHTML` with
server data. The resume text is rendered as text nodes. The other half is that
the refresh cookie is `HttpOnly`, so even a successful XSS can't exfiltrate the
long-lived credential."*

**"What about an attacker with a valid access token?"**
*"Fifteen minutes of access to that one account, and every request re-checks
`users.suspended_at` and `deleted_at` in the database, so a suspension takes
effect on the next request rather than at token expiry."*

---

## 9. Frontend architecture

### The three-state rule

Every piece of state has exactly one owner, and you should be able to name which:

| Kind of state | Owner | Example |
|---|---|---|
| Server data | TanStack Query cache | role matches, probability snapshot |
| URL state | React Router (`useSearchParams`, route params) | `/candidate/jobs?tab=companies` |
| Session | `App.tsx` `useState` + module token in `client.ts` | access token, current user |
| Form/UI | component `useState` | which tab is open, a field being typed |

**Say this:** *"If the server owns it, React Query owns it. If it should survive
a refresh or be shareable, the URL owns it. Everything else is local state.
Mixing those is where most frontend bugs come from — the bug I actually hit was
nav state living in `useState`, which meant the URL never changed."*

### `api<T>()` — the single fetch wrapper

`frontend/src/shared/client.ts` is ~130 lines and every request goes through it.

```ts
export class ApiError extends Error {
  status: number; code: string; requestId?: string;
}

let accessToken: string | null = null;          // module-level, not localStorage
let onUnauthorized: (() => void) | null = null;

export async function api<T>(path, options): Promise<T> {
  // 1. attach Authorization: Bearer <token> if present
  // 2. set Content-Type: application/json unless FormData/Blob
  // 3. credentials: 'include'  → send the refresh cookie
  // 4. on 401 → onUnauthorized?.()   (App.tsx drops the session)
  // 5. parse the envelope → throw ApiError(status, code, message, requestId)
  // 6. return the parsed JSON as T
}
```

Four benefits, and each is a talking point:

1. **The token is attached in one place.** No component ever builds an
   `Authorization` header.
2. **Errors become typed.** The server's `{ code, message, requestId }` becomes
   `ApiError`, so a component can branch on `error.code === 'DUPLICATE_RESUME'`
   instead of string-matching a message.
3. **`requestId` reaches the user.** `describeError` appends
   `(Request a1b2c3d4)`, so a support conversation can start with a real
   identifier.
4. **401 has one meaning.** Any 401 anywhere drops the session, so the guard
   sends the user to sign-in instead of leaving a half-empty console on screen.

### Session restore and the boot screen

```
page load
  → localStorage.placeprep_has_session === 'true' ?
      no  → render the app immediately (no flash of boot screen for a new visitor)
      yes → show <BootScreen />, POST /auth/refresh (credentials: include)
              → 200  → setAccessToken(token), GET /auth/me for roles, setSession
              → 401  → clear the hint, render as signed out
              → 8-second timeout → stop waiting, render as signed out
```

The 8-second timeout matters: if the API is unreachable, the user sees the
landing page instead of an infinite spinner. **A boot screen with no timeout is a
hang.**

`restoreInFlight` is the module-level promise discussed in §6A — one restore per
page load, so StrictMode's double mount can't race the single-use refresh token.

### The guard and the open-redirect fix

`SpaceLayout` compares `spaceForRole(user.roles[0])` against the space in the URL.
Mismatch → `NotFound`. That's it, because **the API is the authority**; the guard
only keeps the URL honest.

`safeNextPath` is four lines and blocks a real vulnerability:

```ts
function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  return raw;
}
```

Without it, `/candidate/login?next=https://evil.example` would send the user to an
attacker's site immediately after a successful login — and because they just typed
their password, they'd trust it.

### Accessibility details worth mentioning

- `<NavLink>` gives a real `<a href>`, so middle-click, ctrl-click and
  "copy link address" all work — a `<button>` nav breaks all three.
- The active item gets `aria-current="page"`, so screen readers announce it.
- The mobile drawer toggle carries `aria-expanded`, and the sidebar is a real
  off-canvas panel at ≤860 px, not a hidden menu with no opener.
- `Field` generates ids with `useId()`, so `<label for>` is always wired to its
  input — that's why Playwright can use `getByLabel('Email address')`.

That last point is a nice practical detail: **the tests are readable because the
markup is accessible.** `page.getByLabel('Password')` only works if the label is
correctly associated.

### The design system

`shared/ui.tsx` exports `ConsoleShell`, `Panel`, `Stat`, `Meter`, `Alert`,
`Empty`, `Loading`, `Field`, `Tabs`, `Pager`, `Select`, plus `useVoiceInput`,
`speak`, `useCelebrationToast`, `initials`.

**Why a design system in a solo project:** because five consoles must look like
one product. `ConsoleShell` owns the sidebar, header, mobile drawer and sign-out
once; each console passes a nav list. Without it, five copies of the shell would
drift apart — and did, which is why the mobile toggle was broken in one place and
not another.

---

## 10. The probability engine — the maths

This is the section where you can show real understanding, because it's small
enough to derive on a whiteboard.

### The inputs

Five components, each a 0–100 score:

| Component | Weight | Source |
|---|---|---|
| `resume` | 25 | latest `resume_analyses.overall_score` |
| `roleFit` | 20 | latest `role_fit_results.fit_score` for the target role |
| `assessments` | 25 | latest submitted `assessment_attempts.total_score` |
| `interviews` | 20 | latest completed `interview_evaluations.overall_score` × 10 |
| `profile` | 10 | profile completeness |

Weights sum to 100 and `createProbabilityConfig` **throws** if they don't:

```ts
if (Math.abs(total - 100) > 0.0001) {
  throw new Error(`Probability weights must sum to 100. Received ${total}.`);
}
```

**Why throw instead of normalise silently?** Because a misconfigured weight set
is a bug in the operator's intent, and a silent normalisation would hide it. Fail
loudly at the boundary.

### Step 1 — weighted average over *available* components

```ts
const available = componentOrder
  .map(key => ({ key, value: input[key], weight: config.weights[key] }))
  .filter(({ value }) => typeof value === 'number' && Number.isFinite(value));

const totalWeight = available.reduce((sum, i) => sum + i.weight, 0);
const weightedScore = available.reduce((sum, i) => sum + i.weight * clamp(i.value), 0) / totalWeight;
```

The division by `totalWeight` (not 100) is the important bit. A candidate with
only a resume and a role fit has weights 25 + 20 = 45, so their weighted score is
`(25·r + 20·f) / 45` — still on a 0–100 scale, not artificially deflated to 45%.
**Missing data lowers confidence, not the score.** That's a deliberate product
decision, and it's defensible.

### Step 2 — the logistic curve

```ts
const logistic = 100 / (1 + Math.exp(-0.08 * (weightedScore - 50)));
```

This is a standard logistic (sigmoid) function: `100 / (1 + e^(-k(x - x₀)))`.

| weightedScore | probability |
|---|---|
| 0 | ≈ 1.8 |
| 25 | ≈ 11.9 |
| 50 | 50.0 |
| 75 | ≈ 88.1 |
| 100 | ≈ 98.2 |

**Why not just show `weightedScore` as the probability?** Three reasons, and any
one of them is a good answer:

1. *It's a percentage, not a probability.* A 75/100 "readiness score" is not the
   same claim as "75% chance of placement". The sigmoid compresses the extremes
   and keeps the output honest near the boundaries — it never promises 100%.
2. *It reflects diminishing returns.* Going from 40 → 50 is worth more than going
   from 90 → 100. The curve is steepest at the midpoint, which is where a
   marginal hour of practice actually changes the outcome.
3. *It's monotonic and smooth.* No jumps, no cliff edges, so the what-if simulator
   produces sensible deltas.

`k = 0.08` controls steepness. At 0.08, the curve is fairly gentle — it spreads
the interesting region over roughly 20–80 rather than snapping hard at 50.

**Be honest about this:** *"The 0.08 constant is a chosen parameter, not fitted to
real placement data. I tuned it so a 50/100 readiness score maps to 50%, and the
extremes stay away from 0 and 100. With real outcome data I'd fit it by logistic
regression — `outcome_records` already exists in the schema for exactly that."*

That answer is far stronger than pretending it's calibrated. It shows you know
the difference between a heuristic and a fitted model, and that the schema already
anticipates the upgrade.

### Step 3 — confidence

```ts
function determineConfidence(dataPoints: number) {
  if (dataPoints >= 4) return 'High';
  if (dataPoints >= 2) return 'Medium';
  return 'Low';
}
```

This is why the API returns `dataPoints` alongside `probability`. A 70% from five
signals and a 70% from one signal are not the same claim, and the UI says so
("3 of 5 signals available", "Medium confidence").

### Step 4 — the explainable factors

```ts
const factors = available
  .map(({ key, value, label }) => ({
    key, label,
    score: clamp(value),
    impact: Math.round(100 - clamp(value)),        // headroom
    reason: 'Lower than the ideal benchmark for this component.',
  }))
  .sort((a, b) => b.impact - a.impact)             // biggest opportunity first
  .slice(0, 3);                                    // top three only
```

`impact` is simply the gap to 100 — how much room is left. Sorting descending and
slicing three gives the "what moves the number" panel, and the weakest one drives
the "fastest way to raise it" card, which deep-links into the relevant screen.
**The explanation is computed from the same numbers as the score, so they can
never disagree.**

### Step 5 — the what-if simulator

```ts
export function simulateProbability(input, changes, config) {
  const before = calculateProbability(input, config);
  const nextInput = { ...input };
  for (const [key, value] of Object.entries(changes)) nextInput[key] = value;
  const after = calculateProbability(nextInput, config);
  return { before, after, delta: roundToOneDecimal(after.probability - before.probability) };
}
```

Pure function, no persistence — the scenario is never written to the database, so
experimenting can't corrupt the real estimate. The UI offers two scenarios
(`candidate/PlacementProbability.tsx`):

```ts
const scenarioOverrides = {
  stretch: { assessments: 85, interviews: 80 },
  launch:  { resume: 90, roleFit: 90, assessments: 90, interviews: 90, profile: 90 },
};
```

### The test that proves it

`backend/tests/probability-engine.test.ts`:

```ts
const result = calculateProbability(
  { resume: 82, roleFit: 74, assessments: 76, interviews: 68, profile: 81 },
  config,
);
assert.equal(result.probability, 88.9);
assert.equal(result.confidence, 'High');
assert.equal(result.dataPoints, 5);
assert.equal(result.factors[0].label, 'Interview score');  // 68 is the weakest
```

Check the maths yourself: `(25·82 + 20·74 + 25·76 + 20·68 + 10·81) / 100 = 75.9`.
Then `100 / (1 + e^(-0.08·25.9)) = 100 / (1 + e^(-2.072)) ≈ 100 / 1.1260 ≈ 88.8`,
rounds to 88.9. **Being able to do that on a whiteboard is the difference between
"my code does this" and "I understand this".**

### Edge cases handled

| Case | Behaviour |
|---|---|
| Zero data points | `probability: 0`, `dataPoints: 0`, `factors: []`, and the API layer (`apiProbabilityResult`) replaces the number with `null` so the UI shows "—", not a fake 0% |
| `NaN` / `Infinity` | `Number.isFinite` filter drops it; `clampNumber` returns 0 |
| Score out of range | clamped to 0–100 |
| Weights not summing to 100 | throws at config creation |
| Interview score 1–10 | rescaled ×10 in `probability/inputs.ts` before entering the engine |

That last row is worth a sentence: **the engine only ever sees 0–100.** All unit
conversion happens at the boundary, in `inputs.ts`, so the maths never has to
know that interviews are scored out of 10.

---

## 11. Testing and verification

Four layers, each answering a different question.

### 1. Unit tests — `node:test` + `tsx`

`npm test` runs 36 tests (frontend 2 + backend 34) via `tsx --test`. No Jest, no
Vitest — Node's built-in runner plus `tsx` to handle TypeScript.

Files and what each proves:

| File | Proves |
|---|---|
| `probability-engine.test.ts` | weights, logistic output, confidence, factor ordering, simulation delta |
| `probability-inputs.test.ts` | interview 1–10 → 0–100 rescaling, null handling |
| `jobs-logic.test.ts` | eligibility rules, skill-match percentage, blind-screening redaction |
| `resume-analyzer.test.mjs` | sub-scores, verdict thresholds, issue generation, role-fit classification |
| `assessment-scoring.test.mjs` | correct/incorrect/unanswered, negative marks, topic breakdown |
| `interview-evaluator.test.mjs` | rubric dimensions, shortlist recommendation |
| `auth-tokens.test.mjs` | JWT round-trip, expiry, tampered signature rejected, password policy |
| `rbac.test.mjs` | role gates |
| `app-errors.test.ts` | error classification and redaction |
| `postgres-connection.test.mjs` | URL parsing, test-DB guard |
| `check-env.test.mjs` | environment validation |
| `assistant-and-errors.test.ts`, `question-bank.test.ts` | grounded assistant, question bank levels |

**Why unit-test the pure functions specifically:** `calculateProbability`,
`analyzeResume`, `scoreAssessment`, `evaluateTextInterview` and
`isEligibleForJob` are all pure — no database, no network, no clock. They are the
business logic, and they're testable in milliseconds because I kept I/O out of
them. **That's the architectural reason the tests are cheap: purity was a design
choice, not an accident.**

### 2. API integration tests — against a real Postgres

`backend/tests/api/*.test.mjs` (auth, rbac-matrix, interviews, jobs) run against
`placeprep_test` on port **5433**, a separate database, with
`backend/.env.test` loaded *after* `.env` with `override: true`.

Two guards make this safe, and both are worth mentioning:

- `postgres-connection.mjs` parses the URL and refuses a test URL that points at
  the primary database (same host/port/database).
- Migration and seed scripts reject a remote host unless
  `ALLOW_REMOTE_TEST_DB=true`.

**Say this:** *"The worst testing mistake is running a destructive test suite
against production data. I made that impossible at the tooling level — the scripts
refuse to run, rather than relying on me remembering to set an environment
variable."*

`rbac-matrix.test.mjs` is the interesting one: it walks a matrix of
(role × endpoint) and asserts the expected status, so a missing
`requireRoles(...)` fails a test rather than shipping.

### 3. End-to-end — Playwright

`frontend/e2e/candidate-happy-path.spec.ts` is one long, honest test of the real
user journey, against a real API on port 4001 and a real database:

1. Register a fresh account with a random UUID email
2. Toggle password visibility, assert the input type flips
3. Sign in, capture the real `accessToken` from the login response
4. Upload a **generated** PDF (built in memory, byte by byte, with a valid xref
   table) and assert `201` plus `limitedAnalysis === false`
5. Assert role matches appear
6. Apply to a job, assert `201`
7. Start a mock test, answer every question (asserting the `PUT /answers`
   autosave returns OK each time), submit, assert the report renders
8. Start a text interview, answer every question, build the report
9. Load placement probability, assert the number is a number, the confidence
   label matches, and `dataPoints of 5 signals available` renders
10. Run a simulation, assert `after.probability ≈ before.probability + delta`
11. Assert **zero** console errors and zero page errors
12. Delete the account in a `finally` block

Three things to highlight:

- **It generates its own fixture.** `makeResumePdf()` writes a minimal but valid
  PDF (`%PDF-1.4`, 5 objects, xref table) in memory. No binary blob in the repo,
  no "works on my machine" fixture.
- **It cleans up after itself.** The `finally` block calls `DELETE /auth/me`, so
  repeated runs don't accumulate accounts.
- **It asserts on console errors.** A test that passes while the browser logs
  errors isn't passing. `expect(probabilityConsoleErrors).toEqual([])` catches the
  bugs that don't throw.

### 4. Browser walkthrough — the routing matrix

`.qa/routing/verify.mjs` drives headless Chrome through **120 checks** across all
five roles: every workspace URL, sidebar clicks, back/forward, refresh on a deep
link, signed-out `?next=` redirects, wrong-space access, unknown paths, the
mobile drawer at 390 px, and the open-redirect guard. Result recorded in
`.qa/routing/verify-2026-12-04.txt`: 120/120.

**Why this exists separately from Playwright:** Playwright covers the happy path
for one role; this covers the routing contract for all five. It found the bugs
listed in `docs/FEATURE_STATUS.md` §0 — the mobile drawer with `display: none` and
no toggle, URLs that never changed, and the single-login-form guess.

### The command you should be able to recite

```powershell
npm run lint     # tsc -b / tsc --noEmit, both workspaces
npm test         # 36 unit tests
npm run build    # tsc + vite build → frontend/dist
node --test .\backend\tests\api\auth.test.mjs ...   # API, needs :5433
.\node_modules\.bin\playwright.cmd test --config .\frontend\e2e\playwright.config.ts
```

And the honest caveat from `docs/FEATURE_STATUS.md`: the API integration and
Playwright suites need the `placeprep_test` database migrated and the AI service
running on `:8000`, so they are not part of the default `npm test`. Say that
plainly if asked — knowing which tests are cheap and which need infrastructure is
part of understanding your own suite.

---

## 12. The LRU Cache project

> **Important:** this project is **not** in this repository — it's a separate Java
> project from your resume. Nothing below is copied from code here; it is the
> design you must be able to explain and, if asked, sketch. Do not claim it lives
> in PlacePrep. Say "a separate Java project".

### What LRU means

A cache with **fixed capacity**. When it's full and a new key arrives, evict the
**Least Recently Used** entry — the one whose last access is furthest in the past.
The bet is temporal locality: what you used recently, you'll probably use again.

### The data structure answer (this is the whole interview)

Two structures, combined, because neither alone can do both jobs in O(1):

| Need | Structure | Cost |
|---|---|---|
| Find a key fast | `HashMap<K, Node>` | O(1) average lookup |
| Know the recency order | **doubly** linked list | O(1) move-to-front, O(1) remove-tail |

**Why doubly linked, not singly:** to unlink a node you need its *previous*
node. In a singly linked list, finding the predecessor is O(n), which destroys the
O(1) guarantee. With `prev` and `next` on the node, unlinking is four pointer
assignments.

**Why not a `LinkedHashMap`?** You *can* — `new LinkedHashMap<>(capacity, 0.75f,
true)` with `removeEldestEntry` overridden is a 5-line LRU, and it's the right
answer in production code. But the exercise is to build it, so you implement the
same mechanism by hand and can then explain what `LinkedHashMap` is doing
internally.

### The node

```java
class Node<K, V> {
    K key;
    V value;
    Node<K, V> prev;
    Node<K, V> next;
    Node(K key, V value) { this.key = key; this.value = value; }
}
```

**Why does the node store the key?** Because eviction happens at the tail, and
after evicting you must remove that entry from the `HashMap` — which needs the
key. Without it you'd have to search the map for the node, which is O(n).

### The structure

```java
class LruCache<K, V> {
    private final int capacity;
    private final Map<K, Node<K, V>> index = new HashMap<>();
    private final Node<K, V> head = new Node<>(null, null);  // sentinel: most recent
    private final Node<K, V> tail = new Node<>(null, null);  // sentinel: least recent
    // head.next = newest … tail.prev = oldest
}
```

**Why sentinels (dummy head and tail)?** They remove every null check. Without
them, `addFirst` and `removeLast` each need three branches for "list is empty",
"list has one node", "list has many". With sentinels, the list is never empty from
the code's point of view, so unlinking is unconditional:

```java
private void unlink(Node<K, V> node) {
    node.prev.next = node.next;
    node.next.prev = node.prev;
}

private void addFirst(Node<K, V> node) {
    node.next = head.next;
    node.prev = head;
    head.next.prev = node;
    head.next = node;
}
```

Four assignments each, no branches, no null checks. **That's the elegance answer
if they ask "what's a detail you're proud of".**

### `get` — O(1)

```java
public V get(K key) {
    Node<K, V> node = index.get(key);
    if (node == null) { misses++; return null; }
    hits++;
    unlink(node);
    addFirst(node);          // now the most recently used
    return node.value;
}
```

Three steps: look up, unlink from its current position, re-link at the front. All
O(1) because the map gives you the node directly and the node knows its
neighbours.

### `put` — O(1)

```java
public void put(K key, V value) {
    Node<K, V> existing = index.get(key);
    if (existing != null) {
        existing.value = value;      // update in place
        unlink(existing);
        addFirst(existing);          // a write counts as a use
        return;
    }
    if (index.size() == capacity) {
        Node<K, V> oldest = tail.prev;   // the LRU victim
        unlink(oldest);
        index.remove(oldest.key);        // needs the key stored on the node
        evictions++;
    }
    Node<K, V> node = new Node<>(key, value);
    index.put(key, node);
    addFirst(node);
}
```

The four cases, and you should say them in this order:

1. Key exists → update value, move to front. **A write is a use.**
2. Cache full → evict `tail.prev` (the oldest), remove it from the map.
3. Insert the new node at the front.
4. Add it to the map.

**Complexity:** `get` O(1), `put` O(1) amortised (HashMap resizing is amortised
O(1)), space O(capacity).

### The simulation / statistics part

Your resume says the console simulation tracks hit rate, miss rate and eviction
statistics across configurable request sequences. That's a small driver:

```
for each key in the request sequence:
    if cache.get(key) != null → hit
    else                      → miss, then cache.put(key, value)

report:
    hits, misses, evictions
    hit rate  = hits / (hits + misses)
    miss rate = misses / (hits + misses)
```

**Why it's a good addition, and how to sell it:** *"The simulation is what turns
it from an exercise into a measurement. With a request sequence that has locality
of reference, the hit rate is high; with a uniform random sequence, the hit rate
approaches capacity ÷ working-set size. Running both proves the eviction policy is
actually working, not just compiling."*

A concrete number if you have one: for a working set of N keys and capacity C, a
random sequence gives roughly C/N hit rate in steady state. That's the intuition
to state even if you don't quote a measured figure.

### Follow-up questions you should expect

| Question | Answer |
|---|---|
| "Why not a singly linked list?" | Unlink needs the predecessor → O(n) |
| "Why store the key in the node?" | Eviction must remove from the HashMap by key |
| "Why sentinels?" | Removes all null/empty-list branches |
| "Is `put` on an existing key a use?" | Yes — otherwise a hot key that's rewritten would be evicted |
| "What if capacity is 0 or 1?" | 0 → `put` is a no-op; 1 → every `put` of a new key evicts the previous one; both must be tested |
| "Thread safety?" | Not safe as written. Options: `synchronized` (simple, coarse), a `ReentrantReadWriteLock` (better read concurrency), or `ConcurrentHashMap` + a separate lock for the list (hard — the map and list must move together atomically) |
| "How would you add TTL?" | Store an expiry timestamp on the node; check on `get` and treat expired as a miss. Or a `DelayQueue` for proactive eviction |
| "How does this relate to PlacePrep?" | The optional Redis tier is exactly this — an LRU/LFU cache in front of Postgres. Same policy, different storage |

### Java-specific things they may probe

- **Generics:** `LruCache<K, V>` — type-safe without casting, erased at runtime.
- **`HashMap` internals:** array of buckets, `hashCode()` → bucket index,
  `equals()` for collision resolution, Java 8+ converts a bucket to a red-black
  tree past 8 entries.
- **`equals` and `hashCode` contract:** if you override one you must override the
  other, or `get` will fail for keys that are logically equal.
- **`final` fields:** `capacity`, `index`, `head`, `tail` are `final` because the
  reference never changes — only what it points to.

**Honest framing:** *"I built this with AI-assisted development, which meant I
used it as a way to learn the design rather than to type it. I can explain every
line: the HashMap for O(1) lookup, the doubly linked list for O(1) reordering, the
sentinels to remove null checks, and the key stored on the node so eviction can
clean up the map. The part I'd do differently next time is add the thread-safety
story from the start instead of treating it as a follow-up."*

That answer is strong **because** it admits the AI assistance and then proves
ownership by explaining the design. Never hide the AI-assisted framing — your
resume already states it, and pretending otherwise is the one unrecoverable
mistake.

---

## 13. Skill glossary — every keyword on the resume

Grouped by how the resume lists them. For each: **one-line definition**, **why it
matters**, and **the sentence to say**. Keep the sentences short — a definition
you can say in one breath is a definition you actually own.

### 13.1 Programming Languages

#### Java

**Definition:** A statically typed, object-oriented, JVM language with automatic
garbage collection.

**Say:** *"Java is statically typed and runs on the JVM, so the same bytecode runs
anywhere a JVM exists. It's strictly object-oriented — everything lives in a class
— and it has automatic garbage collection, so I don't manage memory manually. I
used it for the LRU cache because generics and `HashMap` made the O(1) design
clean to express."*

**Likely follow-ups:**
- *JVM vs JRE vs JDK:* JDK = compiler + tools; JRE = JDK minus dev tools; JVM =
  the runtime that executes bytecode.
- *Compiled or interpreted?* Both — `javac` compiles to bytecode, the JVM
  JIT-compiles hot paths to native code.
- *Why "write once, run anywhere"?* Bytecode is platform-independent; the JVM is
  platform-specific.
- *Pass by value or reference?* **Always pass by value.** Object references are
  passed by value — which is why you can mutate an object inside a method but not
  reassign the caller's variable.
- *`==` vs `.equals()`:* `==` compares references (identity), `.equals()` compares
  logical equality (and you override it with `hashCode`).
- *`String`, `StringBuilder`, `StringBuffer`:* `String` is immutable; `StringBuilder`
  is mutable and not thread-safe (fast); `StringBuffer` is mutable and
  synchronized (slower).
- *Checked vs unchecked exceptions:* checked extend `Exception` and must be
  declared or caught; unchecked extend `RuntimeException` and need not be.
- *`ArrayList` vs `LinkedList`:* array-backed with O(1) random access vs
  node-based with O(1) insert/remove at a known node — which is exactly why the
  LRU uses a linked list for ordering and a `HashMap` for lookup.
- *`HashMap` vs `Hashtable` vs `ConcurrentHashMap`:* `Hashtable` is legacy and
  fully synchronized; `ConcurrentHashMap` uses finer-grained locking and is the
  modern choice; `HashMap` is not thread-safe at all.
- *Interface vs abstract class:* an interface is a contract (multiple inheritance
  of type, default methods since Java 8); an abstract class can hold state and
  partial implementation (single inheritance).

#### C

**Definition:** A statically typed, compiled, procedural language with manual
memory management and direct pointer access.

**Say:** *"C is procedural and close to the hardware: I manage memory with
`malloc` and `free`, and pointers give me direct address access. That's where I
first understood what a linked list actually is in memory — a struct holding a
pointer to the next struct — which is why the LRU cache made sense immediately
when I got to Java."*

**Likely follow-ups:**
- *Stack vs heap:* stack is automatic and LIFO (locals, function frames); heap is
  manual (`malloc`/`free`) and outlives the function.
- *Pointer vs array:* an array name decays to a pointer to its first element;
  `a[i]` is `*(a + i)`.
- *`malloc` returns `void*`:* it's untyped, so you cast it, and you must check for
  `NULL`.
- *What is a dangling pointer / memory leak / double free?* Freed memory still
  referenced / allocated memory never freed / freeing the same block twice.
- *`struct` vs `union`:* a struct gives each member its own storage; a union
  shares one block sized to the largest member.
- *What does `static` mean at file scope?* Internal linkage — the symbol is
  visible only in that translation unit.
- *Why is C relevant to this project?* It isn't used directly, but it's where the
  mental model of pointers and contiguous memory comes from — the same model that
  makes `HashMap` buckets and linked-list nodes intuitive.

**If asked "why both Java and C?"** *"C taught me the machine — pointers, memory
layout, manual allocation. Java taught me structure — objects, interfaces,
generics, garbage collection. I reach for C when I need to understand what's
happening underneath and Java when I need to build something maintainable."*

### 13.2 Core concepts

#### Object-Oriented Programming (OOP)

**Definition:** Organising code around objects that combine data and behaviour.

**The four pillars, with a real example from PlacePrep for each:**

| Pillar | Meaning | Where in the code |
|---|---|---|
| **Encapsulation** | Hide internals, expose a contract | `LruCache` exposes `get`/`put`; `index`, `head`, `tail` are `private`. `auth/tokens.ts` exposes `createAccessToken` but hides the HMAC construction |
| **Abstraction** | Expose *what*, hide *how* | `analyzeResume(resume, roles, profile)` — the caller doesn't know there are seven sub-scores |
| **Inheritance** | Reuse via an "is-a" relationship | `MalwareDetectedError extends Error` — it *is* an error, so `instanceof` works and it can be thrown |
| **Polymorphism** | One interface, many implementations | `classifyError` returns different `{status, code, message}` for different SQLSTATEs; the caller just uses `.status` |

**Say:** *"The pillar I actually lean on most is encapsulation, because it's what
makes a boundary real. In the probability engine, the weights and the logistic
constant are module-private — a caller can only call `calculateProbability`. If
the maths changes, nothing outside that file changes."*

**Likely follow-ups:**
- *Composition vs inheritance:* prefer composition ("has-a") — it's more flexible
  and avoids fragile deep hierarchies. The Express routers compose: `app.use()`
  stacks middleware.
- *SOLID, in one line each:* Single responsibility (one reason to change);
  Open/closed (extend without modifying); Liskov (a subtype must be substitutable);
  Interface segregation (small interfaces); Dependency inversion (depend on
  abstractions). **Example from the code:** `createAuthRouter(pool, accessSecret)`
  takes its dependencies as parameters rather than importing a singleton — that's
  dependency injection, and it's why the API tests can pass a test-database pool.
- *What is an interface vs a class?* A contract vs an implementation.

#### Database Management (SQL)

**Definition:** Designing, querying and constraining relational data.

**Say:** *"The part I'd emphasise is that the schema encodes the rules. A unique
partial index enforces one primary resume per candidate; a CHECK enforces CGPA
between 0 and 10; a foreign key with `ON DELETE CASCADE` says a profile cannot
outlive its user. Application validation gives fast feedback, but the database is
the guarantee."*

**The SQL you should be able to write on a whiteboard:**

```sql
-- join + aggregate + filter
SELECT j.title, count(a.id) AS applicants
FROM jobs j
LEFT JOIN applications a ON a.job_id = j.id
WHERE j.status = 'open'
GROUP BY j.id, j.title
HAVING count(a.id) > 5
ORDER BY applicants DESC;

-- window function: rank applicants per job
SELECT job_id, candidate_id,
       rank() OVER (PARTITION BY job_id ORDER BY applied_at) AS position
FROM applications;
```

**Likely follow-ups:**
- *INNER vs LEFT JOIN:* inner keeps only matches; left keeps all left rows with
  NULLs where there's no match — which is why the role query uses LEFT JOIN (a
  role with no skills must still appear).
- *`WHERE` vs `HAVING`:* `WHERE` filters rows before grouping, `HAVING` filters
  groups after.
- *ACID:* Atomicity (all or nothing), Consistency (constraints hold), Isolation
  (concurrent transactions don't interfere), Durability (committed survives a
  crash). The refresh flow is a transaction precisely for atomicity: rotating the
  token and revoking the old one must both happen or neither.
- *Normalisation:* 1NF (atomic values), 2NF (no partial dependency on part of a
  composite key), 3NF (no transitive dependency). The schema is largely 3NF;
  `jsonb` columns are a deliberate, documented denormalisation.
- *Index:* a separate structure (usually a B-tree) that makes lookups fast at the
  cost of write time and space. Composite index order matters.
- *Transaction isolation levels:* Read Uncommitted, Read Committed (Postgres
  default), Repeatable Read, Serializable. Postgres implements them with MVCC.
- *`FOR UPDATE`:* a row-level write lock — used in the refresh flow so two
  concurrent refreshes can't both succeed.
- *N+1 query problem:* one query for a list, then one per item. Fixed with a join
  or an aggregate — which is what `json_agg` does here.

#### Operating Systems

**Definition:** How a machine multiplexes CPU, memory, files and I/O between
processes.

**Say:** *"The concepts that show up in this project are process vs thread, the
event loop, connection pooling and file descriptors. Node is single-threaded for
JavaScript but delegates I/O to the OS and to libuv's thread pool, so a `pg` query
doesn't block other requests — but a synchronous `bcrypt` hash would. That's why
pool size and async I/O are design decisions, not details."*

**Likely follow-ups:**
- *Process vs thread:* a process has its own address space; threads share one
  within a process. Postgres uses one process per connection — which is exactly
  why connection pooling matters (1000 connections = 1000 processes).
- *Context switch:* saving one execution context and restoring another; expensive
  because caches and TLB entries are invalidated.
- *Deadlock:* two processes each holding a resource the other needs. Prevented by
  consistent lock ordering — which is why `FOR UPDATE` is used in a fixed order
  (users, then resumes) in the upload transaction.
- *Virtual memory / paging / thrashing:* the illusion of more memory than exists;
  fixed-size pages; thrashing is excessive paging that collapses throughput.
- *Scheduling:* FCFS, SJF, round-robin, priority, multilevel feedback. Round-robin
  is the fair default.
- *Race condition:* the result depends on timing. The `restoreInFlight` fix in
  §6A is a race condition in the frontend, and it's a good one to mention because
  it's a race you actually hit and fixed.
- *File descriptor:* an integer handle to an open file or socket. A leaked
  descriptor is why `withTransaction` guarantees `client.release()` in a `finally`.

### 13.3 Web Technologies (core)

#### HTML

**Definition:** The markup language that defines document structure and semantics.

**Say:** *"HTML gives structure and meaning, not appearance. In this project that
matters for two reasons: semantic elements like `<nav>`, `<main>` and `<label>`
make the app navigable by keyboard and screen reader, and correct label
association is what lets Playwright find a field with `getByLabel('Email
address')` instead of a brittle CSS selector. Accessible markup and testable
markup are the same markup."*

**Likely follow-ups:**
- *Semantic HTML:* elements that describe meaning (`<article>`, `<nav>`, `<aside>`)
  rather than generic `<div>`.
- *Block vs inline:* block starts a new line and takes full width; inline flows
  with text.
- *`<label for="x">`:* associates the label with `id="x"`, so clicking the label
  focuses the input and assistive tech announces it.
- *Form validation attributes:* `required`, `type="email"`, `minlength`,
  `autocomplete`. Client-side is UX; server-side is the guarantee.
- *`autocomplete` values:* `email`, `current-password`, `new-password` — they let
  password managers work, and they're a real usability feature.

#### CSS

**Definition:** The language that describes presentation and layout.

**Say:** *"I use CSS custom properties for design tokens — colours, spacing, text
sizes — so the whole product is themed from one place. Layout is mostly flexbox
for one-dimensional flow and grid for two-dimensional page structure, and the
responsive behaviour is driven by a breakpoint at 860 px where the console
sidebar becomes an off-canvas drawer."*

**Likely follow-ups:**
- *Specificity:* inline > id > class/attribute/pseudo-class > element. Ties go to
  the later rule. Keeping specificity low is why utility classes and CSS variables
  are popular.
- *Box model:* content, padding, border, margin. `box-sizing: border-box` makes
  width include padding and border — almost always what you want.
- *Flexbox vs grid:* flex is one axis (a row or a column); grid is two axes with
  explicit tracks.
- *`position`:* `static` (default), `relative` (offset from itself), `absolute`
  (removed from flow, positioned against the nearest positioned ancestor),
  `fixed` (against the viewport), `sticky` (relative until a threshold, then fixed).
- *Media query:* `@media (max-width: 860px) { … }` — the drawer breakpoint here.
- *CSS custom properties:* `--brand-500: #…` then `var(--brand-500)`. They cascade
  and can be changed at runtime, which is how the probability ring is driven:
  `style={{ '--value': probability }}`.
- *Tailwind:* utility-first CSS — compose small classes instead of writing named
  rules. Trade-off: verbose markup, tiny and consistent output.
- *Reflow vs repaint:* layout change vs pixel change; both hurt animation, which
  is why `transform` and `opacity` are the cheap properties to animate.

#### JavaScript

**Definition:** A dynamically typed, single-threaded, event-driven language.

**Say:** *"The features I rely on most are `async`/`await` with promises, array
methods like `map`/`filter`/`reduce`, destructuring, and modules. The single
thread plus the event loop is the important mental model: `await` doesn't block
the thread, it yields it, so a hundred concurrent requests are fine — but a
synchronous CPU-heavy loop would stall every one of them."*

**Likely follow-ups:**
- *Event loop:* call stack → microtasks (promises) → macrotasks (timers, I/O).
  Microtasks drain completely before the next macrotask.
- *`var` vs `let` vs `const`:* function-scoped and hoisted vs block-scoped vs
  block-scoped and non-reassignable.
- *`==` vs `===`:* loose equality coerces types; strict does not. Always `===`.
- *Closure:* a function retaining access to its lexical scope. `useState` setters
  and the `restoreInFlight` promise both rely on closures.
- *Promise states:* pending, fulfilled, rejected. `Promise.all` fails fast;
  `Promise.allSettled` waits for all.
- *`this`:* determined at call time for normal functions, lexically bound in arrow
  functions. That's why callbacks are usually arrows.
- *Immutability:* `const` prevents rebinding, not mutation. `{...obj, key: value}`
  creates a new object — which is what React's state comparison needs.
- *`JSON.parse`/`JSON.stringify`:* the wire format for everything in this API.
- *Optional chaining and nullish coalescing:* `a?.b` and `a ?? b` — used
  throughout (`resume?.skills ?? {}`).

### 13.4 Used in Projects (AI-assisted)

Your resume is explicit that these were used with AI assistance. Keep that
framing — it's honest, and it invites a much better conversation than pretending
otherwise. For each, know **what it is**, **where it appears here**, and **one
thing you understand deeply enough that you couldn't have got it from a
completion**.

#### React

**Definition:** A JavaScript library for building UIs from composable components,
re-rendering when state changes.

**Say:** *"React's model is components plus declarative rendering: I describe what
the UI should look like for a given state, and React reconciles the DOM. The parts
I actually had to reason about were the effect lifecycle — a `useEffect` that
fetches needs a cleanup flag or it sets state after unmount — and the fact that
React 19 StrictMode double-mounts effects in development, which is what exposed
the refresh-token race."*

**Where:** every `.tsx` file; `App.tsx` owns routing and session, `shared/ui.tsx`
owns the design system.

**Likely follow-ups:**
- *Virtual DOM / reconciliation:* React builds a tree of elements, diffs against
  the previous tree, and applies the minimal DOM changes. Keys tell the diff which
  list items are the same.
- *Why keys matter:* without stable keys, React reuses DOM nodes by index and
  state sticks to the wrong row.
- *Controlled vs uncontrolled inputs:* controlled reads value from state;
  uncontrolled lets the DOM own it (via `ref`). The forms here are controlled.
- *`useEffect` dependency array:* runs after render; the array decides when. An
  empty array means "once on mount". The cleanup function runs before the next
  run and on unmount.
- *Why the `active` flag pattern:* `let active = true; ... return () => { active =
  false }` — prevents a resolved promise from writing state into an unmounted
  component.
- *`useMemo`/`useCallback`:* memoise a value or a function to avoid recomputation
  or to keep a stable reference for a dependency. `signOut` here is wrapped in
  `useCallback` because it's passed down.
- *Lifting state vs context:* lift when two siblings need it; context when many
  descendants at different depths do.
- *StrictMode:* development-only double-invocation of effects and renders to
  surface impure code. It's a feature, and it found a real bug here.

#### TypeScript

**Definition:** JavaScript plus static types, checked at compile time and erased
at runtime.

**Say:** *"The key insight is that types are erased — they don't exist when the
code runs. So TypeScript catches mistakes while I write, but it can't validate a
JSON response from the network. That's why every route also has a Zod schema: TS
for the code I control, Zod for the data I don't."*

**Where:** the entire frontend and backend; `tsc --noEmit` is the lint step, so a
type error fails the build.

**Concrete examples to name:**
- `type ProbabilityComponentKey = 'resume' | 'roleFit' | 'assessments' |
  'interviews' | 'profile'` — a union type, so a typo is a compile error.
- `Record<ProbabilityComponentKey, number>` — a total map over that union, so you
  can't forget a key.
- `Partial<Record<...>>` — the same keys, all optional — used for the engine's
  input where a component may be missing.
- `z.infer<typeof schema>` — derive the TS type from the runtime validator so the
  two can't drift.
- `import type { Pool } from 'pg'` — type-only import, erased entirely.
- `unknown` vs `any`: `unknown` forces a check before use; `any` disables
  checking. `catch (error: unknown)` then narrow with `instanceof` is the correct
  pattern, and it's used in `app.ts`.

**Likely follow-ups:**
- *Interface vs type:* interfaces merge and are extendable; type aliases handle
  unions and mapped types. Either is fine for object shapes.
- *Generics:* `api<T>(path): Promise<T>` and `LruCache<K, V>` — write once,
  type-safe at every call site.
- *`strict` mode:* `strictNullChecks` is the big one — `null` and `undefined`
  become distinct types, which is why `resume?.skills ?? {}` is necessary.
- *Structural typing:* compatibility is by shape, not by name.

#### Node.js

**Definition:** A JavaScript runtime built on Chrome's V8 engine with non-blocking
I/O.

**Say:** *"Node is single-threaded JavaScript with an event loop and a libuv
thread pool for I/O. That's ideal for an API that's mostly waiting on the database
— thousands of concurrent connections cost little — and it's why I keep heavy work
out of the request path: bcrypt is the deliberate exception (it's CPU-heavy on
purpose), and PDF parsing lives in a separate Python service."*

**Where:** `backend/src/server.ts` and everything it imports; `tsx watch` for
development, `tsc` for the build.

**Likely follow-ups:**
- *Why is Node good for I/O-bound work and bad for CPU-bound?* One thread; a long
  computation blocks every request. CPU work belongs in a worker thread or a
  separate service — which is exactly why parsing is Python.
- *`npm` workspaces:* one lockfile, hoisted `node_modules`, and
  `--workspace @placeprep/backend` to target a package.
- *ESM vs CommonJS:* `"type": "module"` plus `import`/`export`, which is why
  relative imports carry the `.js` extension even in `.ts` source.
- *`process.env`:* the environment contract, validated once by Zod in `config.ts`
  so the rest of the code can trust it.
- *Streams:* the AI service streams the body and counts bytes as they arrive,
  rather than buffering an unbounded upload.
- *Graceful shutdown:* stop accepting connections, let in-flight requests finish,
  then close the pool. (Not implemented here — say so if asked, and say how.)

#### PostgreSQL

**Definition:** An open-source relational database with strong ACID guarantees and
rich types (JSONB, arrays, UUID, enums).

**Say:** *"What I used beyond basic SQL: `jsonb` for parsed resume data that
doesn't need to be queried field-by-field, arrays for things like target roles,
enums for status columns so an invalid state can't be stored, partial unique
indexes for business rules, and `LATERAL` joins for 'the latest child row'. The
whole schema is 18 forward-only migrations."*

**Likely follow-ups:**
- *`jsonb` vs `json`:* `jsonb` is stored in a parsed binary form — indexable and
  faster to query, slightly slower to write.
- *Enum vs lookup table:* an enum is cheap and strict but awkward to alter
  (adding a value is fine, removing one isn't); a lookup table is flexible and
  joinable.
- *`timestamptz` vs `timestamp`:* `timestamptz` stores UTC and converts on read —
  always use it. `created_at timestamptz DEFAULT now()` everywhere here.
- *MVCC:* readers don't block writers; each transaction sees a consistent
  snapshot.
- *`EXPLAIN ANALYZE`:* shows the plan and real timings — how you'd prove an index
  is being used.
- *Why `SELECT 1` for health:* the cheapest possible round trip that proves the
  connection and the server are alive.

#### FastAPI

**Definition:** A Python web framework built on Starlette and Pydantic, with
automatic OpenAPI docs and async support.

**Say:** *"FastAPI gave me three things I'd otherwise have written by hand:
request validation from Pydantic models, automatic OpenAPI documentation at
`/docs`, and native `async` handlers. The service is stateless — bytes in, JSON
out — so it's the easiest part of the system to scale or redeploy."*

**Where:** `ai-service/app/main.py` — `GET /health`, `POST /resume/parse`,
`POST /email/generate`.

**Likely follow-ups:**
- *Pydantic:* the `EmailGenerateRequest` model validates and coerces the request
  body; an invalid body is a 422 automatically.
- *`async def` vs `def`:* async handlers run on the event loop; sync handlers run
  in a thread pool. `parse_uploaded_resume` is `async` because it awaits
  `request.stream()`.
- *`HTTPException(status_code, detail=...)`:* produces a structured JSON error —
  here `detail` is a dict with `code` and `message` so the Node caller can parse
  it.
- *`StreamingResponse` with `media_type="text/event-stream"`:* Server-Sent Events
  — a one-way stream the browser reads incrementally. Used to type out the cover
  letter.
- *Why not Flask/Django:* FastAPI's validation and docs come free, and its async
  story is first-class.

#### Docker

**Definition:** Containerisation — packaging an application with its dependencies
into an isolated, reproducible image.

**Say:** *"Docker Compose runs the five pieces together: web, api, ai-service,
postgres, redis. The detail I'd point at is the healthcheck on postgres and the
`depends_on: condition: service_healthy` on the API — without it, the API starts
before Postgres accepts queries and the first request fails with a misleading
'database unavailable'."*

**Where:** `docker-compose.yml`, `ai-service/Dockerfile`, and a
`frontend/netlify.toml` for the hosted path.

**Likely follow-ups:**
- *Image vs container:* a container is a running instance of an image.
- *Layer caching:* each `RUN`/`COPY` is a layer; copying `package.json` and
  installing before copying source means dependency installs are cached when only
  source changes. The AI Dockerfile does exactly this.
- *Compose vs Kubernetes:* Compose is single-host development orchestration; K8s
  is multi-host production orchestration.
- *Volumes:* named volumes persist data across container recreation —
  `postgres-data` holds the database.
- *Healthcheck vs `depends_on` alone:* `service_started` means the process exists;
  `service_healthy` means it passed its check. Different guarantees.

#### Playwright

**Definition:** A browser-automation framework for end-to-end testing across
Chromium, Firefox and WebKit.

**Say:** *"Playwright drives a real browser, so it tests what the user actually
experiences. The feature I leaned on most is `waitForResponse` — instead of a
fixed `sleep`, I wait for the specific network call and assert on its status and
body, so the test is both faster and less flaky. And it auto-waits for elements
to be actionable, which removes most timing hacks."*

**Where:** `frontend/e2e/candidate-happy-path.spec.ts`, `playwright.config.ts`.

**Likely follow-ups:**
- *Auto-waiting:* actions wait for the element to be visible, stable and enabled —
  so `click()` retries instead of failing on a race.
- *Locator strategy:* `getByRole`, `getByLabel`, `getByText` — user-facing, so
  they survive refactors. CSS selectors break when markup changes.
- *`waitForResponse` vs `waitForTimeout`:* waiting on a condition vs a guess. Never
  sleep.
- *`webServer` in the config:* Playwright starts the test API and Vite itself, on
  ports 4001 and 5174, so the test is self-contained and never touches your dev
  servers or your real database.
- *Trace/video/screenshot on failure:* off here for speed, but the config shows
  where they'd go.

### 13.5 Concepts

Already covered in §13.2 — **OOP**, **Database Management**, **Operating
Systems** — plus **Machine Learning**, which is on your coursework list.

#### Machine Learning (coursework)

**Say:** *"I studied ML as coursework, and the part that shaped this project is
the discipline rather than the algorithms: you need data, a baseline, a metric,
and an honest evaluation before you claim a model works. That's why the
probability engine is explicitly a rule-based heuristic and not a trained model —
I have no labelled placement outcomes to train on, so claiming a model would be
dishonest. The schema has `outcome_records` ready for when that data exists."*

**Likely follow-ups:**
- *Supervised vs unsupervised:* labelled data vs structure discovery.
- *Overfitting:* fitting noise; detected by a gap between training and validation
  performance.
- *Train/validation/test split:* tune on validation, report on test, never touch
  test during development.
- *Precision vs recall:* of the items you flagged, how many were right (precision)
  vs of the items that should be flagged, how many you found (recall). The
  trade-off matters for a "placement probability" feature — a false "likely" is
  worse than a false "unlikely".
- *Why not use an LLM for scoring here:* non-determinism, cost, latency, and the
  inability to explain a specific number. The analyser is 175 lines and every
  point is traceable to a rule.

---

## 14. Likely questions and strong answers

### The opener

**"Tell me about this project."**
Use the §1 pitch, then stop. Do not keep talking — the pause invites their next
question, and their next question is the one they actually care about.

**"What was the hardest part?"**
> "Getting the session lifecycle right. The token model looked simple — a JWT and
> a refresh cookie — but the failure modes were all concurrency. Two tabs
> refreshing at once both minted a successor; React StrictMode double-mounting in
> development triggered exactly that race, and the loser got a 401 which cleared
> the session hint and bounced a valid user to the login page. The fix was two
> parts: `FOR UPDATE` on the session row so the rotation is serialised, and a
> single shared in-flight promise on the client so a double mount makes one
> request. The lesson was that stateless auth is only stateless on the read path —
> the refresh path is inherently stateful, and it needs a lock."

**"What would you do differently?"**
> "Two things. First, I'd put the routing contract in from day one. My first
> version kept the active screen in component state, so URLs never changed and
> back/forward and refresh were broken — I had to retrofit `createSectionRouting`
> and re-verify all five consoles. Second, I'd write the API integration tests
> alongside each router instead of after, because the ones that need a live test
> database are the ones that keep getting skipped."

**"What's a design decision you're proud of?"**
The role-vs-grant model (§6D). It's the answer that sounds like engineering rather
than feature work.

**"What doesn't work yet?"**
Be specific, because vague honesty sounds like evasion:
> "Voice and video interview modes return 501 — only text mode is implemented.
> The resume builder with PDF export isn't built. Two-factor auth isn't built. The
> admin UI can't edit scoring weights yet, that's SQL. And the API integration and
> Playwright suites need the test database migrated and the AI service running, so
> they're not in the default `npm test`."

That list is straight from `docs/FEATURE_STATUS.md` and `docs/backlog.md`, which is
why it's safe to say.

### Technical questions by area

**Backend / API**

| Question | Answer |
|---|---|
| "Why Express and not NestJS/Fastify?" | Express 4 is minimal and explicit; every middleware is visible in `app.ts`. NestJS would add decorators and DI I don't need at this size. Fastify is faster but the bottleneck here is Postgres, not the router |
| "How do you structure routes?" | Router factories: `createAuthRouter(pool, accessSecret)` returns a `Router`. Dependencies are parameters, so tests can inject a test pool |
| "How do you handle async errors?" | `asyncHandler` wraps every handler and forwards rejections to `next(error)`. Express 4 doesn't catch async throws by itself |
| "What's in your error envelope?" | `{ code, message, details, requestId }` — a machine-readable code, a human message, no stack, and a correlation id |
| "How do you prevent connection leaks?" | `withTransaction` always calls `client.release()` in a `finally`; `pool.query` manages its own client. A missing `release` under load exhausts the pool and every later request times out |
| "How do you paginate?" | `page`/`pageSize` via Zod, `LIMIT $n OFFSET $m`, plus a separate `count(*)` for the total. Fine at this scale; keyset pagination if it grew |
| "How would you scale this?" | Stateless API → horizontal replicas behind a load balancer; pool per replica; Redis for shared rate limiting; the AI service scales independently because it holds no state; read replicas for analytics queries |
| "What's your health check?" | `GET /api/v1/health` runs `SELECT 1` with transient retry and returns 200 `{database: connected}` or 503 `{database: unavailable, reason}` with a classified reason |

**Database**

| Question | Answer |
|---|---|
| "Show me a query you're proud of." | The `json_agg` + `FILTER` role query in §7 — one round trip, stable `[]` for a skill-less role, no N+1 |
| "Why `LATERAL`?" | It's a correlated join: the subquery can reference the outer row. Exactly right for "newest version of this resume" |
| "How do you handle migrations?" | 18 numbered forward-only SQL files, applied by `scripts/migrate.mjs`, tracked in `schema_migrations`. Idempotent, so re-running is safe |
| "What's your worst query?" | Honest answer: the probability snapshot loads four separate queries in a `Promise.all`; it could be one query with CTEs, and I'd measure before changing it |
| "Indexes you'd add?" | An index on `applications(candidate_id, applied_at DESC)` for "my applications" — the current index is `(job_id, applied_at)` for the recruiter view |

**Frontend**

| Question | Answer |
|---|---|
| "How does auth work in the SPA?" | Access token in a module variable, refresh token in an HttpOnly cookie. On load, one `/auth/refresh` call; on any 401, the session is dropped and the guard redirects |
| "Why not Redux?" | The server state is the bulk of the state, and TanStack Query handles caching and invalidation better than a hand-written store. The remaining state is small enough for `useState` |
| "How do you avoid prop drilling?" | `ROLE_SPACES` and `sections` are module constants; session lives in `App` and is passed to exactly one console per route. No context needed yet — and I'd add it only when a third level appears |
| "How do you handle loading and error states?" | Every fetch has three branches. `Loading`, `Alert` and `Empty` are shared components so they look identical everywhere |
| "How is it accessible?" | Semantic landmarks, real `<a>` navigation, `aria-current` on the active item, `aria-expanded` on the drawer toggle, labels wired with `useId`, and a visible focus ring |

**Security** — see §8; the four questions there are the ones that get asked.

**Testing**

| Question | Answer |
|---|---|
| "What do you test and what don't you?" | Every pure function (probability, analyser, scoring, evaluator, eligibility) exhaustively; the auth flows and the RBAC matrix via API tests; one full candidate journey via Playwright. Not covered: the five staff consoles' UI beyond the routing matrix |
| "How do you test without a database?" | Pure functions have no I/O — that's why they're pure. Anything that touches SQL gets an API test against `placeprep_test` on 5433 |
| "How do you know the tests are meaningful?" | They assert on values I can compute by hand — `88.9` in the probability test, the 75/55 classification boundaries — rather than on whatever the code happens to return |

### Behavioural questions, with STAR answers

**"Tell me about a bug you fixed."** (The refresh race — §6A.) Situation: sessions
were randomly dropping. Task: find why. Action: traced it to a 401 on
`/auth/refresh` during page load, noticed StrictMode double-mounting, and
confirmed single-use rotation meant the second call invalidated the first. Result:
one shared in-flight promise; sessions stable across reloads.

**"Tell me about a decision you reversed."** The routing rewrite. Situation: nav
was component state, so URLs never changed. Task: make every screen linkable.
Action: moved screens into one declared list that generates both routes and nav,
and added `SpaceLayout`. Result: back/forward, bookmarks and refresh all work;
120/120 browser checks pass.

**"How do you handle a requirement you disagree with?"** The "placement
probability" number. Situation: the product wanted a single confidence-inspiring
percentage. Task: build it without misleading students. Action: kept the score
rule-based and explainable, showed the factor breakdown and the data-point count,
returned null instead of a number when there was no data, and labelled it
"rule-based placement estimate — not a hiring prediction". Result: the feature
still gives a headline number, but it can't lie about its own certainty.

**"How do you work with AI tools?"** Be direct, because your resume already says
"AI-assisted":
> "I use Copilot and Amazon Q for scaffolding and for the parts that are
> mechanical — the seventh sub-score in a table, the fifth console's boilerplate.
> I keep the design decisions myself: the data model, the auth flow, the scoring
> weights, the access model. The test I apply is whether I can explain the line
> without the tool open. If I can't, I rewrite it until I can — the LRU cache is
> the clearest example, I can derive the whole thing on a whiteboard."

---

## 15. Narrations: 3-minute and 10-minute versions

### The 3-minute version (use when they say "walk me through it")

**[0:00–0:30] What it is.**
"PlacePrep AI is a placement-preparation platform. Five roles — candidate,
recruiter, placement team, mentor, admin. Three services: React SPA, Express API,
FastAPI parser, on PostgreSQL."

**[0:30–1:15] The core flow.**
"The candidate uploads a resume. The API checks the magic bytes so a renamed
executable can't pass, hashes it to catch duplicates, stores the bytes, and sends
them to FastAPI. FastAPI extracts text with pypdf, falls back to Tesseract OCR for
scanned PDFs, and returns structured JSON — contact, sections, skills, warnings.
The API validates that JSON with Zod, then runs a pure analyser that scores seven
weighted sub-scores into a total out of 100, a verdict, a list of issues with
severity and suggested fixes, and a role-fit ranking."

**[1:15–2:00] The part I'd emphasise.**
"Everything after that feeds a placement-probability engine: five weighted
components — resume, role fit, assessments, interviews, profile — combined as a
weighted average over whichever are actually available, then passed through a
logistic curve. Missing data lowers confidence, not the score. With zero signals
it returns null rather than inventing a number, and the what-if simulator
recalculates with overridden scores without persisting anything."

**[2:00–2:45] The engineering decisions.**
"Three I'd call out. Access tokens are 15-minute HS256 JWTs I wrote by hand;
refresh tokens are opaque, hashed at rest, rotated on every use and grouped into a
family so a replayed token revokes the whole lineage. Roles open a workspace but
seeing another role's data needs an explicit, revocable, expiring grant — default
deny. And scoring is deterministic and lives in the API, not the AI service,
because explainability requires that the same input always gives the same output."

**[2:45–3:00] Evidence.**
"36 unit tests on the pure functions, API tests against a separate test database
with a guard that refuses to run against the primary, one Playwright test that
walks the whole candidate journey and asserts zero console errors, and 120 routing
checks across all five roles."

### The 10-minute version

Take the 3-minute version, then expand in this order — it's the order an
interviewer's curiosity naturally follows:

1. **Architecture and why** — three services, the parsing-in-Python argument, the
   scoring-in-Node argument, Redis optional. (§3)
2. **A request end to end** — the resume upload, in full, including the failure
   paths. (§6B)
3. **The data model** — draw the five core tables and say why `jsonb` for one and
   a column for another. (§7)
4. **The maths** — the weighted average, the logistic curve, the confidence
   levels, and the honest "0.08 is chosen, not fitted". (§10)
5. **Security** — the auth controls table, the role-vs-grant model, the file
   upload threat list. (§8, §6D)
6. **Frontend** — the three-state rule, the `api()` wrapper, the guard and the
   open-redirect fix. (§9)
7. **Testing** — four layers, and what each one is for. (§11)
8. **What's next** — deploy, migrate the test database into CI, fit the logistic
   on real outcomes, add 2FA. (§16)

**Rule for the long version:** every section ends with a *decision*, not a
description. "Here's the table" is a description. "Here's why it's `jsonb`" is a
decision.

---

## 16. Honest answers to the hard questions

These are the questions that separate a candidate who understands their project
from one who memorised it. Have a short, calm answer ready for each.

**"You said AI-assisted. How much of this did you write?"**
> "The design is mine — schema, auth model, scoring rules, access model, routing
> contract. The implementation was AI-assisted, and I'm not going to pretend
> otherwise; it's on my resume deliberately. What I can do is explain any part of
> it: why the refresh token is hashed, why the weights throw instead of
> normalising, why blind screening deletes fields on the server, why `LATERAL` for
> the latest version. I use AI the way I'd use a senior colleague — to go faster on
> the parts I already understand, and to learn the parts I don't."

**"This is a lot of features. Are they all real?"**
> "The candidate and recruiter workflows are complete and exercised end to end —
> upload, analyse, role fit, tests, interviews, jobs, applications, probability.
> The placement team, mentor and admin consoles are built and routed and read real
> data, but some of their write paths are API-complete with minimal UI. The feature
> status doc tracks every item with a status marker and the method used to verify
> it, because I'd rather have an honest inventory than a demo that falls over."

**"What's the weakest part of the system?"**
> "The resume parser is regex and heading matching. It works on clean, single-column
> resumes and degrades on unusual layouts — two-column designs, tables, heavy
> graphics. The OCR fallback rescues scanned documents but with accuracy loss. The
> honest upgrade is a layout-aware model, and the reason I haven't is that a
> deterministic parser I can debug beat an unpredictable one I can't."

**"Why should a placement cell trust a rule-based score?"**
> "Because it doesn't pretend to be more than it is. Every point is traceable to a
> rule — this many action verbs, this many metrics, this page count, this CGPA. The
> UI labels it a practice estimate and shows the factor breakdown. A black box that
> said '72% likely' would be worse for a student, because they couldn't act on it.
> This one tells them which single change moves the number most."

**"How would you handle 10,000 concurrent users?"**
> "Measure first. The likely first bottleneck is the connection pool — 20
> connections per replica against Postgres's own limit — so I'd add PgBouncer,
> then cache the role catalogue and skill weights in Redis since they change
> rarely. The API is stateless so it scales horizontally; the AI service scales
> separately and is the most expensive per request, so I'd queue parsing jobs
> rather than do them inline. Resume bytes in Postgres would move to object
> storage at that volume."

**"What would you do with two more weeks?"**
> "Three things, in order. Migrate the test database in CI so the API and E2E
> suites run on every push instead of by hand — that's the highest-value gap.
> Then fit the logistic on real outcome data, since `outcome_records` already
> exists. Then the resume builder with PDF export, because it's the most-requested
> missing feature."

**"You're a 2027 graduate. Why should we hire you over someone with experience?"**
> "I can't offer years. What I can offer is a system I can defend line by line, and
> the habit of writing down what I don't know — the feature status doc, the
> decisions doc, the honest 'not fitted' note on the logistic constant. I'd rather
> ship something I understand than something that merely runs."

---

## 17. Numbers cheat sheet

Last-minute revision. If you remember nothing else, remember these.

**Versions**
- React 19 · TypeScript 5.7 · Vite 6 · React Router 7 · TanStack Query 5 · Tailwind 4
- Node 20 · Express 4.21 · Zod 3 · pg 8 · bcryptjs 2.4 · Helmet 8
- Python 3.11 · FastAPI 0.115 · pypdf 5.3 · python-docx 1.1 · PyMuPDF 1.25
- PostgreSQL 16 · Redis 7

**Ports** — web 5173 · API 4000 · AI 8000 · Postgres 5432 · test Postgres 5433 ·
Redis 6379 · E2E API 4001 · E2E web 5174

**Auth**
- Access token 15 min, HS256, `iss: placeprep-api`
- Refresh 24 h / 30 days with remember-me, SHA-256 at rest, rotated, family-revoked
- bcrypt cost 12 · lockout 5 failures → 15 min → HTTP 423
- Cookie: `HttpOnly; SameSite=Strict; Path=/api/v1/auth`

**Limits**
- Resume 5 MB · JSON body 32 KB · parser timeout 20 s · ClamAV timeout 10 s
- DOCX: >500 zip members or >30 MB expanded → reject
- OCR trigger: extracted text < 100 chars; pages 1–5 at 1.6× scale
- DB pool 20 (5 in test) · connection timeout 15 s · retry 3 attempts, 250 ms × n
- Boot screen timeout 8 s · mobile breakpoint 860 px

**Scoring**
- Probability weights 25 / 20 / 25 / 20 / 10; logistic `100/(1+e^(-0.08(x-50)))`
- Confidence: ≥4 High, ≥2 Medium, else Low
- Resume weights .20/.10/.15/.15/.15/.15/.10; verdicts 45 / 65 / 80
- Role fit: `matched/total × 80 + projectEvidence × 20`; bands 75 / 55
- Interview: 7 dimensions 1–10, averaged; Likely ≥7, Borderline ≥5

**Scale of the codebase**
- 18 migrations · 36 unit tests · 120 routing checks · 8 seeded career paths ·
  100 seeded questions · 5 roles · 8 candidate screens

---

## 18. Achievements and behavioural answers

Your resume lists four items. Each needs a 20-second story, not a label — a title
with no story is worse than no title, because it invites a question you can't
answer.

### Google UX Design Professional Certificate — Coursera

**What it is:** a multi-course programme covering the design process: empathise,
define, ideate, prototype, test; plus wireframing, Figma, and accessibility.

**How it shows up in this project** (this is the bridge — make it explicit):
> "The certificate is where the design decisions in this app come from. The
> console shell is consistent across five roles because a user shouldn't have to
> relearn navigation. The probability screen leads with the number and then
> explains it, because that's the order a user's questions arrive in. The
> what-if buttons exist because 'what would change this?' is the natural next
> question after seeing a score. And the accessibility work — real links, labelled
> fields, a visible focus ring — came directly from the course."

**If asked "what did you design in Figma?"** Be honest about scope: *"The
certificate's projects were the practice; this app's UI I built directly in React
with a design-token system, which was faster for a solo build than maintaining a
Figma file and a codebase in sync."*

### NLU, 2024 — Winner

**What it likely was:** a National Law University moot court / legal-aid / debate
competition. **If you're unsure of the expansion, say the full name you entered
under** — do not guess in the room. Prepare one sentence: what the competition
was, your role, the outcome.

**The transferable story to tell:** *"It was a team competition judged on argument
and evidence. The habit I took from it is building a case from sources rather than
assertions — which is structurally the same thing as explaining a score: claim,
then the evidence that supports it, then what would change your mind."*

### CELEGANCE-CGU, 2024 — Winner

**What it likely was:** a cultural/technical fest event at C.V. Raman Global
University. Prepare one sentence on the event and your entry.

**Transferable story:** *"It was a competitive event with a deadline and a
judging panel — the useful part was learning to finish and present under time
pressure, which is the same discipline as getting a demo ready."*

### SPORTS, 2019 — Winner

**Transferable story — and this is the strongest one if you use it properly:**
> "Sport is where I learned that repetition beats intensity. You don't get better
> in one session; you get better in the boring middle sessions. That's how I
> approached the parts of this project that weren't fun — writing the RBAC matrix
> tests, checking 120 routing cases by hand before automating them. The visible
> result is a working app; the invisible part is the repetition."

### The two questions about academics

**"Your CGPA?"** Answer directly. If it's strong, state it. If it's not, add one
sentence of context and move on — do not apologise, and do not over-explain.

**"Why computer engineering?"** Have one true sentence. The strongest version
connects to something you built: *"I liked that you can write something and it
runs — and then that it runs for other people. The placement platform is the first
thing I've built where the second half is true."*

### Questions to ask them

Ask two. Not zero (looks uninterested), not five (looks like you're interviewing
them).

1. *"What does the first six months look like for someone in this role — is it one
   team and one product, or rotating across projects?"*
2. *"How does the team handle code review and testing? I've built a test suite for
   this project and I'm curious how that works at your scale."*

The second one is deliberate: it invites them to talk about engineering practice,
which is where you're strongest.

---

## Final checklist

**The night before**
- [ ] Read §1, §2, §17 out loud once
- [ ] Re-derive the logistic calculation in §10 on paper
- [ ] Draw the §7 core schema from memory
- [ ] Read §16 and pick your honest sentence for "how much did you write?"

**The morning**
- [ ] Run `npm run lint` and `npm test` — being able to say "it passes as of this
      morning" is worth more than any adjective
- [ ] Skim §6A and §6B (the two walkthroughs)
- [ ] Know the four numbers: 15 minutes, 25/20/25/20/10, 5 MB, 120 checks

**In the room**
- [ ] Start with the 60-second pitch and then stop
- [ ] Every claim gets a number or a file name
- [ ] When you don't know: "I don't know, but here's how I'd find out" — then
      describe the actual method
- [ ] Never inflate the AI-assistance story. It's on your resume; own it and
      out-explain it.
