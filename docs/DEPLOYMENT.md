# Going live — running the app and deploying it

Two parts:

1. **§1 — Commands to run the app** on this machine (dev) and as a production
   stack (Docker).
2. **§2 — Deploying to the internet**, split exactly the way you asked:
   **frontend → Netlify**, **backend + AI service → other domains**.

> Ground truth for everything below: `backend/src/app.ts` (CORS, body limit),
> `backend/src/auth/routes.ts` (refresh cookie), `frontend/src/shared/client.ts`
> (`credentials: 'include'`), `backend/src/config.ts` (env schema),
> `frontend/vite.config.ts` (dev proxy), `frontend/nginx.conf` (prod proxy),
> `docker-compose.yml`.

---

## 1. Commands to start the application

### 1.1 Local development (three processes)

**Option A — one command** (opens three PowerShell windows, kills whatever is
on ports 5173/4000/8000 first):

```powershell
Set-Location 'C:\Users\Prudhvi\Desktop\Mine\Others\Bronzie Workspace\Project'
powershell -ExecutionPolicy Bypass -File .\start.ps1
```

It starts exactly these three (do them by hand if the script fails):

```powershell
# 1) AI service (FastAPI) — port 8000, needs a venv with ai-service/requirements.txt
Set-Location '<root>\ai-service'
py -3.11 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r .\requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# 2) Backend API — port 4000
Set-Location '<root>'
.\node_modules\.bin\tsx.cmd watch .\backend\src\server.ts

# 3) Frontend (Vite) — port 5173, MUST run from the frontend\ folder
Set-Location '<root>\frontend'
..\node_modules\.bin\vite.cmd --host 0.0.0.0 --port 5173
```

**Option B — npm workspaces** (frontend + API only; start the AI service
separately as above, otherwise resume upload returns a parser error):

```powershell
npm.cmd run dev          # concurrently: vite :5173 + tsx watch :4000
```

**Database, once per machine, before the first start:**

```powershell
docker compose up -d postgres postgres-test
npm.cmd run check-env --workspace @placeprep/backend
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run dev
```

Health checks: `http://localhost:4000/api/v1/health` ·
`http://localhost:8000/health` · web `http://localhost:5173`.
Demo login `candidate.1@example.test` / `SEED_USER_PASSWORD` (default
`PlacePrep-Dev-2026!`).

### 1.2 Production stack on one machine (Docker Compose)

```powershell
# 1. .env at the repo root (read by docker-compose.yml)
Copy-Item .env.example .env
notepad .env        # set JWT_ACCESS_SECRET (>=32 chars) and FRONTEND_URL (the public URL)

# 2. build and start web + api + ai-service + postgres + redis
docker compose up -d --build

# 3. schema + data inside the postgres container's network
docker compose run --rm api sh -c "node scripts/migrate.mjs"
docker compose run --rm api sh -c "node ../node_modules/tsx/dist/cli.mjs scripts/seed.mjs"

# 4. verify
docker compose ps
curl http://localhost:4000/api/v1/health
```

In this setup the browser only talks to **one origin**: nginx serves the SPA and
proxies `/api/` → `api:4000` (`frontend/nginx.conf`), so CORS and the refresh
cookie stay first-party. That is the simplest correct production topology.

---

## 2. Deployment — frontend on Netlify, backend on its own domains

### 2.1 The layout you are aiming for

```mermaid
flowchart LR
  B[Browser] -->|"https://placenprep.netlify.app"| N["Netlify CDN<br/>frontend/dist"]
  N -->|"/api/* 200 rewrite"| F["https://jobsim-api.onrender.com<br/>Express API"]
  F --> P[("PostgreSQL 16<br/>Neon / RDS / Railway")]
  F -->|"AI_SERVICE_URL"| A["https://jobsim-ai.onrender.com<br/>FastAPI"]
  A --> T["PDF/DOCX parsing + OCR"]
```

Three deployable pieces, three domains:

| Piece | Folder | Platform examples | Its URL goes into |
|---|---|---|---|
| Frontend (static) | `frontend/` | **Netlify** | API's `FRONTEND_URL` |
| API (Node) | `backend/` | Render · Railway · Fly.io · VPS | Netlify's `/_redirects`, `frontend/.env.production` |
| AI service (Python) | `ai-service/` | Render · Fly.io · Railway · HF Spaces | API's `AI_SERVICE_URL` |
| Database | — | Neon / Supabase / RDS / Railway | API's `DATABASE_URL` |

### 2.2 How the browser reaches the API (important)

`frontend/src/shared/client.ts` calls `fetch(path)` with a **relative** path
(`/api/v1/...`) and `credentials: 'include'`. So the frontend cannot call
`jobsim-api.onrender.com` directly — the browser would send
`https://placenprep.netlify.app/api/...`.

Two supported ways to bridge that:

**(a) Proxy through Netlify (recommended).** Netlify rewrites `/api/*` to the API
domain. The browser thinks everything is same-origin, which also makes the
`SameSite=Strict` refresh cookie work (`backend/src/auth/routes.ts` sets
`placeprep_refresh; HttpOnly; SameSite=Strict; Path=/api/v1/auth; Secure`).
Requires one CORS entry on the API for the Netlify origin (the redirect is
server-side, but preflights from forms/uploads can still appear).

**(b) Point the frontend at the API domain** with `VITE_API_BASE_URL` and
enable CORS. That needs the cookie to be `SameSite=None`, which the code does
**not** do today — so on cross-site hosting use (a), or make the one-line change
in §4.

### 2.3 Backend → API host (Render / Railway / Fly.io / VPS)

Environment variables (exact names from `backend/src/config.ts`):

| Variable | Value | Why |
|---|---|---|
| `NODE_ENV` | `production` | turns on `Secure` cookie, strict JWT check, SSL |
| `DATABASE_URL` | `postgresql://…?sslmode=require` | hosted Postgres |
| `JWT_ACCESS_SECRET` | ≥ 32 random chars, not starting with `local-` | `config.ts` throws otherwise |
| `FRONTEND_URL` | `https://placenprep.netlify.app` | **CORS allow-list** (`app.ts` line 40) |
| `AI_SERVICE_URL` | `https://jobsim-ai.onrender.com` | resume parsing, email generator, admin health |
| `CLAMAV_HOST` | *(optional)* | a clamd daemon on port 3310; unset = uploads are accepted unscanned |
| `REQUIRE_MALWARE_SCAN` | `false` | `true` refuses unscanned uploads, and then `CLAMAV_HOST` is mandatory (the API will not boot without it) |
| `RESUME_STORAGE` | `database` | keeps resume bytes in Postgres so they survive a redeploy; `disk` writes `uploads/resumes` |
| `RESEND_API_KEY` + `MAIL_FROM` | *(optional)* | email provider; unset = signup link returned inline and reset disabled |
| `DB_CONNECTION_TIMEOUT_MS` | `15000` | cold-start tolerance |
| `API_PORT` | `10000` on Render | listen port — `server.ts` uses `environment.API_PORT` only |
| `REDIS_URL` | optional | cache/rate-limit; app degrades without it |

Start command: `npm run build --workspace @placeprep/backend` then
`node backend/dist/server.js` (root directory = repo root). `server.ts` binds
`environment.API_PORT`, **not** `PORT` — so set `API_PORT` to a **literal** port
number. Render's env-var editor does not expand `$PORT`, so use `10000`
(Render's default web-service port), not `API_PORT=$PORT`.

**Docker on Render**: Root Directory = `backend`, Dockerfile Path =
`./Dockerfile`. Do **not** use Root Directory = repo root with
`backend/Dockerfile` — the build context is the root, so `COPY src ./src` looks
for `src/` at the repo root and fails.

**Migrations and seed on the host** — run once, from a shell in the service (or
locally with the production `DATABASE_URL`):

```powershell
$env:DATABASE_URL = 'postgresql://USER:PASS@HOST:5432/placeprep?sslmode=require'
npm.cmd run db:migrate
npm.cmd run db:seed
```

Use the provider's **direct** endpoint for this and its **pooled** endpoint for
the runtime `DATABASE_URL`, and keep `DATABASE_URL_TEST` on a separate database
entirely (see `docs/DATABASE_DEPLOY.md`).

**Uploads**: the bytes go into `resume_versions.file_bytes` (migration 018), in
the same transaction as the row, so a resume survives a redeploy with no paid
disk or bucket. Set `RESUME_STORAGE=disk` only on a host with a persistent
volume. Extract: `GET /resumes/:id` reads the metadata; the parsed content is
what the UI renders, so the bytes are the original document for download.

### 2.4 AI service → its own host

Python 3.11 as a Web Service (Render/Railway/Fly; the repo already has
`ai-service/Dockerfile`, which installs Tesseract). On Render: Root Directory =
`ai-service`, Dockerfile Path = `./Dockerfile`, Docker Command empty — the
Dockerfile starts uvicorn on `${PORT:-8000}`, and Render passes `PORT=10000`.

```bash
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port $PORT
```

Endpoints the backend calls: `GET /health`, `POST /resume/parse`,
`POST /email/generate`. Keep it private if the host supports internal URLs
(Render private services / Fly `.internal`); its address goes into the API's
`AI_SERVICE_URL`.

### 2.5 Frontend → Netlify

**1. `frontend/netlify.toml` is already committed** and is the whole Netlify
config — base, build command, publish dir, Node version, the `/api/*` bridge and
the SPA fallback:

```toml
[build]
  # No base: Netlify runs install + build from the REPO ROOT (the only place a
  # package-lock.json exists). Set Package directory = frontend in the UI so
  # Netlify finds this file; paths below are relative to the base (repo root).
  command = "npm run build --workspace @placeprep/frontend"
  publish = "frontend/dist"

[build.environment]
  NODE_VERSION = "20"

[[redirects]]          # API bridge (§2.2a)
  from = "/api/*"
  to   = "https://jobsim-api.onrender.com/api/:splat"
  status = 200

[[redirects]]          # SPA fallback — refresh on /recruiter/jobs must not 404
  from = "/*"
  to   = "/index.html"
  status = 200
```

**2. Replace `https://jobsim-api.onrender.com`** with your real API domain in
that file. Keep it in the file, not in the Netlify UI: file-based redirects win,
and a UI redirect is shadowed on the next push.

**3. `frontend/.env.production`** — only needed for §2.2(b) (calling the API
domain directly instead of proxying). Leave it out for the recommended setup:

```ini
# VITE_API_BASE_URL=https://jobsim-api.onrender.com
```

**4. If you prefer Netlify's UI over the file** (Site configuration → Build &
deploy), use the same values:

| Setting | Value |
|---|---|
| Base directory | *(blank — do not set it)* |
| Package directory | `frontend` |
| Build command | `npm run build --workspace @placeprep/frontend` |
| Publish directory | `frontend/dist` |
| Environment variable | `NODE_VERSION=20` |

Setting Base to `frontend` fails with *"The npm ci command can only install
with an existing package-lock.json"*: the lockfile lives only at the repo root.

**5. Custom domain**: Site configuration → Domain management → add your domain,
then set that same URL as the API's `FRONTEND_URL`. The current deployment uses
`https://placenprep.netlify.app` (`placeprep.netlify.app` was unavailable).

### 2.6 Order of operations (first deploy)

1. Create the Postgres database → run `db:migrate` + `db:seed` (§2.3).
2. Deploy the AI service → note `https://jobsim-ai.onrender.com`.
3. Deploy the API with `DATABASE_URL`, `JWT_ACCESS_SECRET`, `AI_SERVICE_URL`,
   `FRONTEND_URL=https://placenprep.netlify.app`, `API_PORT=10000` → check
   `https://jobsim-api.onrender.com/api/v1/health` returns `{"status":"ok"}`.
4. Deploy the frontend to Netlify (pick the `frontend` app, Base blank, Package
   directory `frontend`, Publish `frontend/dist`) → open the site, sign in as
   `candidate.1@example.test`.
5. Smoke test: login, refresh the page (session restores from the cookie),
   `GET /api/v1/health` through the Netlify domain (proves the proxy), open
   Explore Jobs. Resume upload returns 503 until `CLAMAV_HOST` is set.

### 2.7 Netlify caveats specific to this codebase

- Netlify hosts **static files only** — neither `backend/` nor `ai-service/`
  can run there (needs a Node server and a Python server). That is why they get
  their own domains.
- The rewrite proxy keeps the browser same-origin, so `SameSite=Strict` works.
  If you instead call the API domain directly, the cookie is dropped — change
  `SameSite=Strict` to `None` (requires `Secure` + HTTPS) in
  `backend/src/auth/routes.ts` `setRefreshCookie()` **and** `clearRefreshCookie()`.
- `frontend/public/sw.js` and `manifest.webmanifest` are served as-is; keep the
  SPA fallback rule *after* the `/api/*` rule or API calls will return HTML.

### 2.8 Files added for this guide

- `frontend/netlify.toml` — Netlify build + `/api/*` proxy + SPA fallback.
- `frontend/.env.example` — documents the optional `VITE_API_BASE_URL`.
- `frontend/wrangler.toml` — the same SPA fallback/caching for Cloudflare Pages.

No existing file was modified; nothing here changes local behaviour, because
`vite.config.ts` still proxies `/api` to `http://localhost:4000` in development.

---

## 3. Quick command sheet

```powershell
# local dev
powershell -ExecutionPolicy Bypass -File .\start.ps1
npm.cmd run dev

# database
docker compose up -d postgres postgres-test
npm.cmd run db:migrate ; npm.cmd run db:seed

# verify before shipping
npm.cmd run lint
npm.cmd test
npm.cmd run build

# production stack locally
docker compose up -d --build

# frontend deploy (Netlify CLI)
npx netlify-cli deploy --build --prod --dir frontend    # requires netlify login + site link
```

## 4. Database for a deployed app — hosted Postgres (required)

A local database only works while the API runs on the same machine. Once the API
is on Render/Railway/Fly and the frontend is on Netlify, the API must reach
PostgreSQL over the internet. All of these are plain PostgreSQL 16, so the code
in `backend/src/db.ts` works unchanged — only `DATABASE_URL` differs.

| Provider | Free tier | Best for | Notes for this code |
|---|---|---|---|
| **Neon** (<https://neon.tech>) | yes, scale-to-zero | quickest start, serverless | two endpoints: `-pooler` for runtime, direct host for `db:migrate`/`db:seed`; URL needs `?sslmode=require` |
| **Supabase** (<https://supabase.com>) | yes | dashboard + auth/storage extras | Project → Database → Connection string; use port 5432 (session) for migrations, 6543 (transaction pooler) for the API |
| **Render Postgres** | free 30-day | keeps API + DB on one host | internal URL avoids egress; same `sslmode=require` |
| **Railway / Aiven / Azure Flexible / AWS RDS** | paid | production | Aiven and Azure need the CA cert; RDS uses `sslmode=require` |

The review earlier that called these "inaccurate" was about **recommending** a
cloud vendor for *local* development in `DATABASE_DEPLOY.md`. For a *deployed*
app they are not optional — the API container has no localhost Postgres.

### 4.1 Steps, for any provider

1. Create the database. Copy **two** URLs: the direct/session one (migrations)
   and the pooled one (runtime). Both look like
   `postgresql://USER:PASSWORD@HOST:PORT/DB?sslmode=require`.
2. From this machine, apply schema and seed against the **direct** URL:

   ```powershell
   $env:DATABASE_URL = 'postgresql://USER:PASSWORD@HOST:5432/DB?sslmode=require'
   npm.cmd run db:migrate
   npm.cmd run db:seed
   ```

   Idempotent: re-run if a provider drops an idle connection mid-seed.
3. Put the **pooled** URL in the API host's env as `DATABASE_URL`, plus
   `NODE_ENV=production` (enables `ssl: { rejectUnauthorized: true }` in
   `db.ts`) and `DB_CONNECTION_TIMEOUT_MS=15000` for cold starts.
4. Confirm from the API: `GET https://jobsim-api.onrender.com/api/v1/health` must return
   `{"status":"ok","database":"connected"}`.
5. Keep a **separate** test database for CI (`DATABASE_URL_TEST`); never point it
   at production — the code rejects a test URL equal to `DATABASE_URL`.

### 4.2 What changed in the repo for this

- `scripts/setup-db-nodocker.ps1` — creates roles + databases on a local
  PostgreSQL (used to bring this machine up: 15 migrations + full seed now
  applied). Not needed for a hosted DB; use §4.1 instead.
- `backend/.env.test.example` — documents both the native (5432) and the
  Compose (5433) test URLs.
- Nothing in `backend/` changed: `postgresConnectionOptions()` already turns on
  SSL only when the URL contains `sslmode=require`, which is what every provider
  below requires.

---

## 5. Known gaps to close before public launch

- `SameSite=None` change only if you choose §2.2(b) (API called cross-site directly).
- A malware scanner (`CLAMAV_HOST`) is optional. Without one, uploads are
  accepted and recorded as unscanned; `REQUIRE_MALWARE_SCAN=true` is the
  fail-closed mode for a deployment that must not accept unscanned files.
- Resume files live in Postgres (`RESUME_STORAGE=database`), so they survive a
  redeploy without a persistent disk.
- **Email**: with no provider (`RESEND_API_KEY` + `MAIL_FROM`) the API runs in
  no-email mode — signup returns its verification link inline and
  `GET /api/v1/auth/capabilities` reports `signupEnabled:false`, which makes the
  login page hide "Create account" and show the sample accounts instead. Set
  both to enable real signup and password reset.
- Netlify's **Visitor access** must be set to **Public**. Password protection
  answers every request with a 401 login redirect — including `/api/*` — so the
  SPA never reaches the API.
- `FRONTEND_URL` in `app.ts` is a single origin — for a second frontend domain
  (e.g. preview deploys), CORS must become a list.
- The AI service must be reachable from the API host's outbound network (it needs
  Tesseract, and the API calls it over the internet via `AI_SERVICE_URL`).
