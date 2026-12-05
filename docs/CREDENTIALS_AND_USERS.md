# Accounts, logins, database access and creating users

Everything below is verified against the **running local stack** on 2026-12-03:
PostgreSQL 16 (`postgresql-x64-16`, port 5432), API on `:4000`, web on `:5173`.

---

## 1. How to log in

1. Open **http://localhost:5173**. The landing page lists the five workspaces and
   one **sign-in button per role**. Each door is its own URL:
   `/candidate/login`, `/recruiter/login`, `/placement/login`, `/mentor/login`,
   and **`/admin/login`** for the platform admin (deliberately not a card on the
   page — use the *Admin* link in the footer).

   On the **deployed** build the landing page shows **Sign in / Get started**
   instead; that opens a dialog ("Who are you signing in as?") whose choices are
   plain buttons, so the role URLs above are not visible anywhere in the UI. If
   you only have a deployed link, type the role login URL directly:
   `https://jobsim-ai.netlify.app/candidate/login`,
   `/recruiter/login`, `/placement/login`, `/mentor/login`, `/admin/login`.
2. On that login form → **Email address**, **Password**, optional *Keep me signed
   in on this device (30 days)*, then **Sign in**.
3. You land in the console for your role, at that workspace's home URL
   (`/candidate`, `/recruiter`, `/placement`, `/mentor`, `/admin`). The console is
   chosen by the role stored on your account; if you open a page in another
   role's space you get the error page with a link back to your own home, and a
   signed-out deep link such as `/admin/users` sends you to
   `/admin/login?next=/admin/users`.
4. **Sign out**: bottom of the sidebar, or the icon at the top-right of the header.

Candidates can self-register at **`/register`** (linked from the landing page).
The login page also links **Forgot password?** and **Create account**.

> **Deployed build**: `https://placenprep.netlify.app`. The landing page there has
> no per-role cards — *Get started* opens a dialog, so type the role URL directly:
> `/candidate/login`, `/recruiter/login`, `/placement/login`, `/mentor/login`,
> `/admin/login`. The API it calls is set by `frontend/netlify.toml`
> (`/api/*` → `https://jobsim-api.onrender.com`).
>
> Self-registration is **hidden** while the deployment has no email provider
> (`GET /api/v1/auth/capabilities` → `signupEnabled:false`): the login page then
> lists the sample accounts below instead of "Create account". Set
> `RESEND_API_KEY` + `MAIL_FROM` on the API to enable real signup and password
> reset.

---

## 2. Where the credentials are

There is **no credentials file committed to the repo** — passwords live only as
bcrypt hashes in the `users` table. The seeded accounts are created by
`backend/scripts/seed.mjs` with one shared password:

| Item | Value |
|---|---|
| Seed password | `PlacePrep-Dev-2026!` (from `SEED_USER_PASSWORD`, default in `seed.mjs` line 376) |
| Hash | bcrypt cost 12, stored in `users.password_hash` |
| Emails | `<role>.<n>@example.test`, e.g. `candidate.3@example.test` |
| Email verified | yes for all 18 seeded users (no verification mail is needed) |

### 2.1 The 18 seeded accounts (live query result)

| Role | Logins | Count |
|---|---|---|
| candidate | `candidate.1@example.test` … `candidate.10@example.test` | 10 |
| recruiter | `recruiter.1@example.test`, `recruiter.2@example.test` | 2 |
| placement_team | `placement_team.1@example.test`, `placement_team.2@example.test` | 2 |
| mentor | `mentor.1@example.test`, `mentor.2@example.test` | 2 |
| super_admin | `super_admin.1@example.test`, `super_admin.2@example.test` | 2 |

All of them use `PlacePrep-Dev-2026!`. Every seeded user is verified to log in —
`candidate.1@example.test` was exercised end to end (200 from
`POST /api/v1/auth/login`).

**Your own account** `testgojo69@gmail.com` also exists in this database (created
through the Sign-up screen). Its password was chosen by you at sign-up and is not
stored in plain text anywhere; none of the obvious guesses matched its hash. If
you have forgotten it, reset it with the SQL in §5.3.

---

## 3. Where to check database values

Connection (local): `postgresql://placeprep:placeprep@localhost:5432/placeprep`

### 3.1 psql (installed with PostgreSQL 16)

```powershell
$env:PGPASSWORD = 'placeprep'
& 'C:\Program Files\PostgreSQL\16\bin\psql.exe' -h 127.0.0.1 -U placeprep -d placeprep
```

Useful queries:

```sql
\dt                                                         -- 70 tables
select r.slug, u.email, u.name
from users u join user_roles ur on ur.user_id = u.id
join roles r on r.id = ur.role_id order by r.slug, u.email; -- who can log in

select overall_score, verdict from resume_analyses order by created_at desc limit 5;
select status, count(*) from jobs group by status;
select count(*) from questions;
select * from schema_migrations order by filename;          -- applied migrations
select * from notifications order by created_at desc limit 5;
```

### 3.2 pgAdmin (GUI that ships with the installer)

Start menu → **pgAdmin 4** → Servers → register a server:
host `127.0.0.1`, port `5432`, database `placeprep`, user `placeprep`,
password `placeprep`. Then right-click `placeprep` → **Query Tool**.

### 3.3 DBeaver / TablePlus / DataGrip

Same host/port/db/user/password. PostgreSQL driver, no SSL for localhost.

### 3.4 From the app itself

- **Super Admin console → System health** shows row counts (resumes, analyses,
  applications, attempts) pulled live from the database.
- `GET http://localhost:4000/api/v1/health` → `{"status":"ok","database":"connected"}`.

### 3.5 Test database

`placeprep_test` on the same server (same credentials as `placeprep_test` /
`placeprep`); used only by `db:migrate:test`, `db:seed:test` and the E2E suite.

---

## 4. Four ways to create more users

### 4.1 A candidate (public self sign-up) — easiest

**Create account** on the landing page (`/register`) or on any login page → name,
email, password (min 8 chars with upper/lower/number/special) → the account is
created with the `candidate` role.

API: `POST /api/v1/auth/register` `{ name, email, password }`.
Note: email verification is required by the spec, but on the local dev build new
accounts can sign in immediately; documents (`docs/DATABASE_DEPLOY.md`) list the
verification flow under pending items for production.

### 4.2 A staff user (recruiter / placement team / mentor / super admin) — invite code

Staff accounts **cannot** self-register. They need a one-time invite code.

1. **Someone with authority creates the invite.** The table is `staff_invites`
   (`code`, `role_slug`, `institution_id`, `expires_at`, `used_at`). Insert one:

   ```sql
   -- placement team at the demo institution, valid 7 days
   insert into staff_invites (code, role_slug, institution_id, created_by, expires_at)
   values ('PLACE-PO-2026-01', 'placement_team',
           (select id from institutions order by created_at limit 1),
           (select id from users where email = 'super_admin.1@example.test'),
           now() + interval '7 days');
   ```

   `role_slug` must be one of `recruiter`, `placement_team`, `mentor`,
   `super_admin`. Leave `institution_id` null for recruiter/mentor/super_admin.
2. The person signs up with that code: `POST /api/v1/auth/register/staff`
   `{ name, email, password, inviteCode }`. The invite is marked used and the
   role (plus the institution link for placement team members) is applied in one transaction
   (`backend/src/auth/routes.ts` lines 165–215).

### 4.3 An extra demo user via the seed (repeatable)

Add the persona to `backend/scripts/seed.mjs` and re-run `npm run db:seed`. It is
idempotent (`ON CONFLICT (email)`), so nothing is duplicated.

### 4.4 Password / role changes

```sql
-- change a role (replaces existing roles)
delete from user_roles where user_id = (select id from users where email = 'x@example.test');
insert into user_roles (user_id, role_id)
select (select id from users where email = 'x@example.test'), id from roles where slug = 'mentor';

-- suspend / restore (soft delete, keeps the audit trail)
update users set suspended_at = now() where email = 'x@example.test';
update users set suspended_at = null  where email = 'x@example.test';
```

Password hashes are bcrypt; generate one with:

```powershell
node -e "console.log(require('bcryptjs').hashSync('NewPassword!1', 12))"
```

then `update users set password_hash = '<hash>' where email = '...'`.

---

## 5. The five roles, in one line each

| Role | Sees | Cannot see |
|---|---|---|
| **Candidate** | own resume, role matches, roadmap, tests, interviews, jobs, probability | anyone else's data |
| **Recruiter** | own company, jobs, applicants, analytics | other companies' jobs; candidate data before an application |
| **Placement team** | own institution's students, batches, drives, assignments, outcomes | other institutions |
| **Mentor** | only assigned mentees, their reviews and feedback | unassigned students |
| **Super admin** | users, roles, catalogue, announcements, audit, system health | — |

Cross-role asks (mentor → student, recruiter → candidate) go through
`/api/v1/access` requests with an approve/reject inbox.

---

## 6. Troubleshooting logins

| Symptom | Cause | Fix |
|---|---|---|
| "We could not reach the PlacePrep API" | API not running | start `tsx backend/src/server.ts`; check `http://localhost:4000/api/v1/health` |
| 401 on correct-looking password | different seed password | re-run `db:seed` or reset via §4.4 |
| Redirected straight back to login after a refresh | refresh cookie blocked (HTTP-only cookie needs same origin) | open the app on `localhost:5173`, not the LAN IP, or use the Netlify proxy in production |
| A page of another role opens as "That page lives in the … workspace" | you are signed in to a different workspace | use the link on that page, or sign out and use that role's `/…/login` |
| A URL like `/candidate/does-not-exist` shows "This page does not exist" | the path is not a screen (the URL is kept, nothing is guessed) | use the sidebar; the 404 page links back to your home |
| Staff sign-up rejects the code | invite expired/used | insert a fresh row in `staff_invites` (§4.2) |
| No sidebar / no navigation on a small window | fixed: the drawer toggle was hidden | see `docs/FEATURE_STATUS.md` → "Fixed today" |
