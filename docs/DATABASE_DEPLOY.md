# Database deployment — what goes into PostgreSQL, where, and how

> No cloud vendor is required. The project's own `docker-compose.yml` provides
> PostgreSQL 16 locally; a hosted provider (Neon / Supabase / RDS / Azure) is
> mentioned only as an alternative afterwards.

---

## 1. What exactly is uploaded

Two things, both already in this repo. Nothing is uploaded by hand.

| Upload | Source file(s) | Script | Creates |
|---|---|---|---|
| **Schema** (tables, enums, indexes, constraints) | `backend/migrations/001_initial_schema.sql` … `015_request_based_access.sql` (**15 files**) | `npm run db:migrate` | 70 tables, `access_request_kind` / `access_request_status` / `access_grant_scope` enums, `pgcrypto` extension. Each applied file is recorded in `schema_migrations`. |
| **Data** (demo workspace) | `backend/scripts/seed.mjs`, `backend/scripts/seed-data.mjs` | `npm run db:seed` | The rows listed in §2. Idempotent: every write is an upsert or a guarded insert, so re-running never duplicates. |

`backend/scripts/migrate.mjs` reads `DATABASE_URL` from `backend/.env`.
`backend/scripts/seed.mjs` runs under `tsx` so it uses the *same* analyzer,
scorer and interview evaluator as the API — seeded scores equal real scores.

### 1.1 Connection settings the scripts read

| Variable | File | Used by |
|---|---|---|
| `DATABASE_URL` | `backend/.env` | API (`src/db.ts`), `db:migrate`, `db:seed` |
| `DATABASE_URL_TEST` | `backend/.env.test` | `db:migrate:test`, `db:seed:test`, API integration tests, Playwright |
| `JWT_ACCESS_SECRET` | `backend/.env` | API auth (`src/config.ts` requires ≥ 32 chars) |
| `SEED_USER_PASSWORD` | `backend/.env` | Password for every seeded demo account (default `PlacePrep-Dev-2026!`) |
| `DB_CONNECTION_TIMEOUT_MS` | `backend/.env` | Pool connection timeout, default `15000` (`src/config.ts`) |
| `DB_POOL_MAX` | `backend/.env` | Pool size, default `20` (`src/db.ts`) |

---

## 2. Exact seed contents

Written by `backend/scripts/seed.mjs`. The counts below are **measured** on the
local PostgreSQL 16 this project's URLs point at (`db:migrate` + `db:seed`, then
queried with psql):

```text
users 18 · students 10 · open_jobs 32 · analyses 10 · attempts 16 · interviews 10 · drives 18
role_catalog 40 (active) · questions 100 · schema_migrations 15
```

| Section | Rows | Details |
|---|---|---|
| `roles`, `permissions`, `role_permissions` | 5 roles, ~60 permissions | candidate, recruiter, placement_team, mentor, super_admin (lines 69–109, 327–358) |
| `institutions`, `batches` | 1 / 1 | “PlacePrep Demo University”, “Class of 2026” Computer Science |
| `users`, `user_roles` | **18** | `candidate.1…10`, `recruiter.1…2`, `placement_team.1…2`, `mentor.1…2`, `super_admin.1…2`, all `@example.test`, bcrypt cost 12, email pre-verified. (376–414) |
| `skills`, `skill_resources` | ~43 skills, 11 resources | Free course links per skill (163–190, 423–438) |
| `role_catalog`, `role_skill_weights` | **40 active roles** across 11 industries, 5 weighted skills each (first 3 `must_have`) | Technology, Data & AI, Design, Business, Finance, Marketing, Healthcare, Legal, Education, Media, Government, Science (111–161, 440–457) |
| `questions` | 100 | 20 hand-written technical MCQs (DSA, DB, OOP, OS, CN) + 80 generated (percentages, number series, expression evaluation, vocabulary). `visibility='global'`, approved (231–303, 459–467) |
| `company_profiles`, `company_members` | 18 / memberships | Companies from the job list; recruiters alternate as company admins (473–492) |
| `jobs` | **32 open** | Fresher **and** experienced; every industry; skills, CGPA, rounds, package range, `employment_type`, `seniority`, `work_mode`, `openings` (194–229, 494–529) |
| `assessments`, `assessment_sections` | 1 / 1 | “PlacePrep Core Skills Check”, 30 min, 20 questions, pass 60 (531–555) |
| `placement_institutions` | 2 | Both placement team members scoped to the demo institution |
| `mentor_assignments` | 10 | Candidates split across the 2 mentors, one archived |
| `candidate_profiles` | 10 | 20 deterministic personas in `seed-data.mjs` cycled; CGPA, branch, links, target roles (9–490) |
| `resumes`, `resume_versions` | 10 / 10 | Primary resume per candidate, parsed JSON as `resume_versions.parsed_data` (no real PDF is stored) |
| `resume_analyses`, `resume_issues`, `role_fit_results` | 10 / N / N | Produced by the real `analyzeResume()` — score, sub-scores, verdict, issues, top role matches |
| `assessment_attempts`, `attempt_answers`, `attempt_question_order`, `assessment_assignments` | **16 attempts** | 1–2 prior attempts per candidate, scores from the real `scoreAssessment()` |
| `interview_sessions`, `interview_questions`, `interview_answers`, `interview_evaluations` | **10 sessions** | technical / hr_behavioral / full_simulation, evaluated by `evaluateTextInterview()` |
| `applications`, `shortlist_decisions`, `outcome_records` | ~9 | applied / shortlisted / rejected + outcomes for calibration |
| `skill_gap_plans`, `roadmap_tasks` | 10 / 40 | 4-week roadmap; mentors assigned as `assigned_by` |
| `resume_reviews` | ~27 | mentor approved / needs_work / flagged |
| `notifications`, `practice_streaks`, `practice_activity_log`, `user_points`, `user_achievements`, `user_access_events`, `consent_records` | per candidate | Streak 2–7 days, XP, three consent flags (`ai_analysis`, `recruiter_sharing`, `audio_recording`) (903–965) |
| `placement_drives` | **18** | One drive per company, open/draft |
| `platform_settings` | 2 | `scoring_weights` `{resume:25, roleFit:20, assessments:25, interviews:20, profile:10}`, `resume_thresholds` (1007–1019) |
| `audit_logs` | 6 | For the admin audit page |

Demo logins: `<role>.<n>@example.test` / `SEED_USER_PASSWORD`.

---

## 3. Where to run it — option A (recommended): the project's own Postgres

`docker-compose.yml` already defines `postgres` (host port **5432**) and
`postgres-test` (host port **5433**). This is the same Postgres 16 the code was
written against, with no SSL/pooler differences and no data-egress concerns.

```powershell
Set-Location 'C:\Users\Prudhvi\Desktop\Mine\Others\Bronzie Workspace\Project'
docker compose up -d postgres postgres-test
docker compose ps          # both should report "healthy"
```

`backend/.env` (already the default):

```ini
DATABASE_URL=postgresql://placeprep:placeprep@localhost:5432/placeprep
```

`backend/.env.test` (copy from `backend/.env.test.example`):

```ini
DATABASE_URL_TEST=postgresql://placeprep_test:replace-with-local-test-password@127.0.0.1:5433/placeprep_test
```

> **No Docker on this machine?** Skip to §3.1 — the native Windows PostgreSQL 16
> install, which is what this project's URLs already assume (`localhost:5432`
> for the primary, `127.0.0.1:5432` for the test database).

---

### 3.1 Option A2 — native PostgreSQL 16, no Docker (this machine)

Docker is not installed here (`docker` is not a recognised command, there is no
WSL2 VM platform, and `Docker Desktop.exe` is absent), so Compose cannot be
used. Use the native server instead. It listens on **5432** exactly like the
Compose service, so `backend/.env` needs no change beyond the password.

**Step 1 — install PostgreSQL 16** (elevated PowerShell, i.e. *Run as
administrator* — a machine-wide install requires it):

```powershell
winget install -e --id PostgreSQL.PostgreSQL.16 --silent --accept-package-agreements --accept-source-agreements
```

The installer creates the `postgres` superuser, a Windows service
`postgresql-x64-16` (start type Automatic) and `C:\Program Files\PostgreSQL\16`.

Check it came up:

```powershell
Get-Service postgresql-x64-16
& 'C:\Program Files\PostgreSQL\16\bin\psql.exe' --version
```

If the service is not running:

```powershell
Start-Service postgresql-x64-16      # elevated
```

**Step 2 — create the two roles and two databases** (the project's own script;
idempotent, so re-running only resets the passwords):

```powershell
Set-Location 'C:\Users\Prudhvi\Desktop\Mine\Others\Bronzie Workspace\Project'
powershell -ExecutionPolicy Bypass -File .\scripts\setup-db-nodocker.ps1 -PgPassword '<postgres superuser password>'
```

It creates the `placeprep` + `placeprep_test` roles and matching databases on
port 5432, then prints the two env lines. Flags: `-AppPassword`, `-PgRoot`,
`-SkipTest`.

**Step 3 — point the app at it.** `backend/.env` already contains
`DATABASE_URL=postgresql://placeprep:placeprep@localhost:5432/placeprep`, which
is exactly what the script creates, so change it only if you used a different
`-AppPassword`. For the test database:

```powershell
Copy-Item .\backend\.env.test.example .\backend\.env.test
# its default is already the native-install URL on port 5432
```

> Port conflict: if something already listens on 5432, stop it or create the
> databases on another port and update both URLs. Check with
> `netstat -ano | Select-String ':5432'`.

**Step 4 — schema and data** (§4 steps 1–3): `check-env` → `db:migrate` → `db:seed`.

**Verified on this machine (2026-12-03):** PostgreSQL 16.16 installed via winget
(service `postgresql-x64-16`; the superuser password is the one chosen at install —
pass it with `-PgPassword`, it is deliberately not recorded here) →
`scripts/setup-db-nodocker.ps1 -PgRoot 'C:\Program Files\PostgreSQL\16' -PgPassword '<superuser password>'`
→ `db:migrate` applied 15 migrations → `db:seed` completed. Live counts: 18 users,
10 analyses, 16 attempts, 10 interviews, 18 drives, 40 active roles, 100 questions.

> **Hosted Postgres instead?** That is the right choice once the app is deployed —
> see §5 of `docs/DEPLOYMENT.md` (Neon / Supabase / RDS) and §3 "Option B" below.
> A local database only serves a locally running API.

### Option B (only if you need hosting): a managed Postgres

Same schema, same commands, different `DATABASE_URL`. Differences that matter:

- The URL needs `?sslmode=require`; `backend/src/postgres-connection.mjs` only
  switches SSL on when it sees exactly `sslmode=require`.
- Use the provider's **direct** endpoint for migrations/seeding, and its
  **pooled** endpoint only for the running API.
- The seed commits after every candidate (`seed.mjs`, `await client.query('COMMIT')` at the end of the per-candidate loop) precisely because single 15-minute transactions against hosted Postgres get terminated. The earlier attempt (2026-12-02) died with `server conn crashed?` on a Neon host (`ep-curly-bar-b5rhlot9…`, see `backend/restore.out.txt`); re-running is safe because every write is an upsert.

---

## 4. The commands, in order

```powershell
Set-Location 'C:\Users\Prudhvi\Desktop\Mine\Others\Bronzie Workspace\Project'

# 0. dependencies + env files (once)
npm.cmd install
if (-not (Test-Path .\backend\.env)) { Copy-Item .\backend\.env.example .\backend\.env }

# 1. validate env (prints missing vars, never prints secrets)
npm.cmd run check-env --workspace @placeprep/backend

# 2. schema — 15 files, in filename order
npm.cmd run db:migrate

# 3. data — prints the "Seed complete:" totals
npm.cmd run db:seed

# 4. test database (separate DB, used by API + E2E tests)
Copy-Item .\backend\.env.test.example .\backend\.env.test
npm.cmd run db:migrate:test --workspace @placeprep/backend
npm.cmd run db:seed:test --workspace @placeprep/backend

# 5. run
npm.cmd run dev      # API :4000  ·  Web :5173
```

Verify what landed, using `psql` inside the container:

```powershell
docker compose exec postgres psql -U placeprep -d placeprep -c "select count(*) from schema_migrations;"
docker compose exec postgres psql -U placeprep -d placeprep -c "select count(*) users from users;"
docker compose exec postgres psql -U placeprep -d placeprep -c "select count(*) from role_catalog where active;"
docker compose exec postgres psql -U placeprep -d placeprep -c "select status, count(*) from jobs group by status;"
docker compose exec postgres psql -U placeprep -d placeprep -c "select count(*) from questions;"
```

Expected: migrations = 15, users = 18, role_catalog = 40, questions = 100.

From the app side: `GET http://localhost:4000/api/v1/health`, then sign in as
`candidate.1@example.test` with your `SEED_USER_PASSWORD`.

---

## 5. Navigation inside PostgreSQL

Once connected with `psql` (or pgAdmin / DBeaver / any GUI pointed at the same
URL), the schema is a plain `public` schema of tables. Grouped by feature:

| Feature | Tables |
|---|---|
| Identity & RBAC | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `refresh_sessions`, `account_action_tokens` (002) |
| Institution & people | `institutions`, `batches`, `candidate_profiles`, `placement_institutions`, `mentor_assignments`, `mentor_groups` (015) |
| Company & access control | `company_profiles`, `company_members`, `access_requests`, `access_grants`, `staff_invites`, `handoff_messages` (015) |
| Resumes | `resumes`, `resume_versions`, `resume_analyses`, `resume_issues`, `resume_reviews` |
| Roles & skills | `role_catalog`, `skills`, `role_skill_weights`, `role_fit_results`, `skill_gap_plans`, `roadmap_tasks`, `skill_resources` |
| Assessments | `questions`, `question_tags`, `assessments`, `assessment_sections`, `assessment_attempts`, `attempt_question_order`, `attempt_answers`, `assessment_assignments`, `code_submissions`, `proctor_events` |
| Challenges & saved jobs | `challenges`, `challenge_attempts` (009), `saved_jobs` (010) |
| Interviews | `interview_sessions`, `interview_questions`, `interview_answers`, `interview_evaluations` |
| Jobs & hiring | `jobs`, `applications`, `shortlist_decisions`, `application_notes` (014), `interview_schedules`, `placement_drives`, `outcome_records` |
| Engagement | `engagement_events`, `daily_goals` (014), `practice_streaks`, `practice_activity_log`, `user_points`, `achievements`, `user_achievements`, `notifications`, `announcements` (014) |
| Assistant & mentor notes | `assistant_messages` (014), `mentor_feedback` (014) |
| Platform | `platform_settings`, `user_preferences`, `scoring_weight_sets`, `placement_probability_snapshots`, `audit_logs`, `consent_records`, `user_access_events`, `feature_flags`, `schema_migrations` |

Common queries:

```powershell
docker compose exec -it postgres psql -U placeprep -d placeprep
```

```sql
\dt                          -- list tables
\d+ role_catalog             -- columns, indexes, constraints of one table
\dn                          -- schemas
select filename, applied_at from schema_migrations order by filename;
select slug, name, industry from role_catalog order by industry, name;   -- 41 roles
select email from users where email like '%@example.test' order by email; -- 34 demo logins
select company_id, title, experience_level, industry from jobs order by created_at desc limit 10;
select u.email, ra.overall_score, ra.verdict
from resume_analyses ra
join resume_versions rv on rv.id = ra.resume_version_id
join resumes r on r.id = rv.resume_id
join users u on u.id = r.candidate_id
order by ra.created_at desc limit 10;
select title, week_number, completed_at is not null as done
from roadmap_tasks order by plan_id, week_number limit 12;
\x on                         -- expanded output (read a wide row)
\q                            -- quit
```

Fallback without Docker/psql — Node with the project's own `pg` dependency:

```powershell
node -e "const pg=require('pg');(async()=>{const c=new pg.Client({connectionString:process.env.U,ssl:process.env.U.includes('sslmode=require')?{rejectUnauthorized:false}:undefined});await c.connect();const r=await c.query(process.argv[1]);console.log(r.rows);await c.end();})()" "select count(*)::int as users from users"
```

(set `$env:U` to the value of `DATABASE_URL` first).

---

## 6. Resetting

```powershell
# wipe only the test database volume
npm.cmd run db:test:reset --workspace @placeprep/backend

# wipe the primary database (destructive)
docker compose down -v
docker compose up -d postgres
npm.cmd run db:migrate
npm.cmd run db:seed
```
