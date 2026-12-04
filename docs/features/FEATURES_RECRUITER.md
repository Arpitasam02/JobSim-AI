# Recruiter — complete feature walkthrough

Log in as `recruiter.1@example.test` or `recruiter.2@example.test`
(`PlacePrep-Dev-2026!`). Each recruiter belongs to one or more company profiles
(`company_members`); everything below is **scoped to their own company** — another
company's jobs, assessments and applicants are invisible (403).

Sidebar: **Overview · My jobs (badge = job count) · Post a job · Applicants
(badge = total applicants) · Analytics · Companies**, then Sign out.

| Path | Screen (header) | Backing API |
|---|---|---|
| `/recruiter` | Overview | `GET /api/v1/recruiter/overview` (job counts, funnel, latest applications) |
| `/recruiter/jobs` | My jobs | `GET/POST/PUT /api/v1/recruiter/jobs` |
| `/recruiter/jobs/new` | Post a job (edit reuses this URL) | `POST /api/v1/recruiter/jobs`, `PATCH /api/v1/recruiter/jobs/:id` |
| `/recruiter/applicants` | Applicants | `GET /api/v1/recruiter/jobs/:id/applicants`, `GET /api/v1/applications/:id` |
| `/recruiter/analytics` | Analytics | `GET /api/v1/recruiter/overview` (funnel + totals; a failing call shows a retry alert) |
| `/recruiter/companies` | Companies | `GET /api/v1/recruiter/companies` |

Each row is a real route (back/forward and refresh work); `/recruiter` is the
Overview, with no `/recruiter/overview` alias.

---

## 1. Overview (pipeline at a glance)

Verified panels: **Pipeline funnel**, **Latest applications**, plus the four stat
tiles (open roles, total applicants, in interview, hired). All numbers come from
`GET /api/v1/recruiter/overview`, scoped to the jobs of companies you belong to.
A fresh recruiter with no jobs shows "No applications yet" — that empty state is
correct, not an error.

---

## 2. My jobs

Panel **Your job postings**. A recruiter with no postings of their own sees
"No jobs posted yet" (the demo companies belong to the seed recruiters, so
`recruiter.1` can appear empty even though 18 companies exist) — use **Post a job**
to add one.

---

## 3. Post a job (create/edit form)

Fields you can set (stored on `jobs`):

| Field | Notes |
|---|---|
| Title, description | required |
| Role | picker from the 40-role catalogue (links role-fit scoring) |
| Industry | free text, defaults from the chosen role |
| Required skills | multi-select from `skills` |
| Minimum CGPA | eligibility filter |
| Eligible branches / graduation years | eligibility filter |
| Location, work mode (onsite/hybrid/remote) | |
| Employment type, seniority (entry/mid/senior), openings | |
| Package min / max (₹) | displayed as LPA |
| Deadline | date |
| Rounds | ordered list, e.g. Resume screen → OA → Technical → HR |
| Status | Draft (hidden from candidates) or Open |

Validation errors come back field by field. Saving returns 201 with the job id.

---

## 4. Applicants (shortlisting)

For a chosen job:

- Ranked list by **JD match score** with an explanation per candidate
  ("matched 8/10 skills").
- Adjustable filters: skills, CGPA, projects, keywords, score range.
- **Apply** / **Shortlist** / **Reject** buttons — single row or bulk selection;
  bulk actions write `shortlist_decisions` with your chosen reason template.
- **Open applicant** → in-page drawer: full candidate profile, resume highlights and
  per-application status, with the decision actions inline.
- **Blind screening** toggle hides name, photo, gender and college until a candidate
  is shortlisted.

Data isolation: a candidate's resume and reports become visible only after they
apply to your job (or opt in to recruiter visibility).

---

## 5. Analytics

Verified panel: **Stage distribution**. Numbers are scoped to your company's jobs.

---

## 6. Companies

Panel **Your companies** — a card per company you are a member of, with your sub-role
(**admin**) and its open-job count. Verified on this machine: `recruiter.1` is admin
of **Accenture, Infosys, Lexbridge Partners, Meridian Consulting, Meridian Finance
Advisory, Northstar Software, PixelCraft Studio, Signal Weekly, TechCorp India**
(9 companies, 1–4 jobs each).

When you need access to something you do not own (a candidate's full resume before
an application, an internal note from another team), use **Request access** —
it becomes a request in the `/api/v1/access` inbox with an approve/reject decision
and per-request messages.

---

## 7. Assessments and interviews (recruiter side)

- Create a company assessment from the question bank or your own questions; invite
  candidates by email link; set a cut-off; auto-advance those who pass.
- Schedule interviews: slots, interviewers, video link; fill evaluation forms into a
  consolidated scorecard; record **hire / hold / reject** and offer status.
- Your assessment is visible only to your company (visibility = `company`).

---

## 8. What a recruiter cannot do

| Action | Result |
|---|---|
| See another company's job/applicant | 403 `FORBIDDEN` (no data leaked) |
| See a candidate who has not applied (unless opted in) | not listed |
| Edit the platform catalogue, scoring weights or user roles | 403 — Super Admin only |
| Post as Draft and have candidates see it | Draft jobs never appear in `/jobs` |
