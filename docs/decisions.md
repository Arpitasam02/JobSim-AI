# Implementation Decisions

- The workspace started with only the product prompt and no existing application or Git repository.
- The frontend uses Vite, React, and TypeScript. React Router, TanStack Query, Recharts, and Tailwind are included for the product UI's planned routes, server state, visualizations, and styling.
- The API is an Express TypeScript service, and the AI boundary is a separate FastAPI service. Analysis providers will be adapter-based; this first milestone exposes health checks only and requires no paid credentials.
- PostgreSQL and Redis run locally through Docker Compose. The Compose database credentials and fallback JWT secrets are development-only and must be replaced for any shared or deployed environment.
- The first screen started as a candidate dashboard shell with illustrative sample metrics. It has since been replaced by real data: authentication, resume analysis, assessments, interviews and probability scoring are implemented and read from PostgreSQL.
- The API and web app run locally against PostgreSQL 16 on `127.0.0.1:5432` (API `:4000`, web `:5173`). Docker is not required for this path — `scripts/setup-db-nodocker.ps1` provisions a portable cluster.
- The first migration uses PostgreSQL UUIDs and JSONB for evolving parsed-resume and scoring payloads; user deletion is soft-deleted while associated retained history follows explicit foreign-key policies.
- Seed accounts are generated for local development only. They are email-verified to ease UI and API development, and all share a configurable seed password.
- Access tokens use short-lived HS256 signatures; opaque refresh tokens are stored hashed and rotated in an HttpOnly, SameSite=Strict cookie. Development email tokens are returned only in development responses until a real email adapter is configured.
- Resume files are stored in a private local directory in development. PDF/DOCX bytes are checked against MIME type and file signature; ClamAV is used when configured, and production uploads fail closed without a scanner. The AI service extracts document text and attempts OCR for scanned PDFs.
- Resume scoring is deterministic and evidence-based in this milestone. It makes no LLM calls and does not invent experience; every generated rewrite is labeled for candidate verification. Role fit currently uses weighted skill evidence and exact project-skill mentions rather than embeddings.
- Node.js/npm are available and the frontend/API TypeScript builds and unit tests pass. PostgreSQL is listening on port 5432 and migrations + seed have been applied; the remaining gap is an isolated `placeprep_test` database for the API/E2E suites (`docs/backlog.md`).

## Deferred milestones

Resume builder with export, 2FA, an editable scoring-weight admin UI, a mail adapter, and a hosted deployment still follow the build order in the source prompt. Every console (candidate, recruiter, placement team, mentor, platform admin) now exists as a route-driven workspace; see `docs/FEATURE_STATUS.md`.