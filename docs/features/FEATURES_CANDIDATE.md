# Candidate — complete feature walkthrough

Log in as `candidate.N@example.test` / `PlacePrep-Dev-2026!`.
Console shell: left sidebar (drawer under 860px via the ☰ button), header with text-size
control (**− / % / +**), **Ask AI**, and a sign-out icon.

Sidebar order (8 items + Sign out):

| # | Nav item | Header title | Backing API |
|---|---|---|---|
| 1 | Overview (badge `🔥N` = streak) | Overview | `/api/v1/engagement/summary` |
| 2 | My resume | My resume | `/api/v1/resumes`, `/api/v1/resumes/:id/analyze` |
| 3 | Role matches | Role matches | `/api/v1/me/role-fit` |
| 4 | Skill roadmap | Skill roadmap | `/api/v1/me/skill-gap`, `/api/v1/me/roadmap` |
| 5 | Mock tests | Mock tests | `/api/v1/tests`, `/api/v1/tests/:id/start`, `/api/v1/tests/:id/submit` |
| 6 | Mock interviews | Mock interviews | `/api/v1/interviews`, `/api/v1/question-bank/preview` |
| 7 | Explore jobs | Explore jobs | `/api/v1/jobs` |
| 8 | Placement probability | Placement probability | `/api/v1/me/placement-probability` |

---

## 1. Overview (dashboard)

What you see: 4 stat tiles (resume score, top role match, readiness, placement
probability) that show **—** with "0 until analysed" until a resume exists; top role
matches; readiness/questions; next 3 recommended actions; upcoming tests/interviews;
7-day activity heatmap; streak and XP.

Clickable items:

| Element | Action |
|---|---|
| Stat tile (score / role / probability) | jumps to the matching workspace |
| "Upload resume" / "Analyse" CTA | → My resume |
| Top role card | → Role matches for that role |
| Recommended action rows | → the relevant workspace (resume / tests / interviews) |
| Heatmap day | tooltip with the date and activity type |
| Sidebar badge `🔥N` | reflects the real streak; recalculated by `/engagement` |

Scores are 0/— until an analysis exists (`GET /me/dashboard` → `hasAnalyzedResume`).

---

## 2. My resume

| Control | What it does | Limit / rule |
|---|---|---|
| Drag & drop / choose file | uploads PDF or DOCX | ≤ 5 MB; type checked by MIME **and** magic bytes; password-protected or unreadable files are rejected with a message |
| Version list | every upload becomes v1, v2…; one is **Primary** | multiple versions per candidate |
| Parsed-data editor | review and correct contact, summary, education, skills, projects, experience, certifications, achievements | used for analysis, never assumed correct |
| Run analysis | produces score, 7 sub-scores, verdict, issues | async; target < 30 s |
| Verdict banner | `READY TO APPLY` ≥80 · `ALMOST READY – MINOR FIXES` 65–79 · `NEEDS IMPROVEMENT` 45–64 · `NOT READY – MAJOR REWORK` <45 | critical issues cap the verdict |
| Issue list | grouped Critical / Important / Nice-to-have, each with what/why/location/fix and a before→after rewrite | suggestions labelled "verify accuracy" |
| Match a JD | paste a job description → keyword match %, missing keywords, tailored bullets | |
| Compare versions | score delta and issues resolved between two versions | |

PDF re-check: dumps, scans and multi-column layouts fall back to OCR; if text is
still unreadable you get the **critical** "Resume cannot be read by ATS" issue.
Prompt-injection text inside a resume is treated as data, never as instructions.

---

## 3. Role matches

- Lists **all 40 active roles** (11 industries), searchable and sortable.
- Per role: **fit %**, matched vs missing skills (must-have vs good-to-have), a plain
  reason ("You match 7/10 required skills; missing: Docker, SQL joins").
- Buckets: **Apply now** ≥75 · **Apply after small upskilling** 55–74 · **Not yet** <55.
- Buttons: *View skill gap* (opens the gap panel in place) and *Practice interview*
  (stores the role and jumps to Mock interviews).
- Zero state: if no resume is analysed the screen says so instead of showing 0-fit rows.

---

## 4. Skill roadmap

- Per role: missing skills ranked by priority, estimated learning hours, and curated
  free resources (`skills` + `skill_resources` tables).
- **30/60/90-day plan** in 4 phases — Foundation → Applied practice → Portfolio →
  Interview readiness — over 12 weeks, with per-phase counters and a progress %.
- Tick a task → `roadmap_tasks.completed_at` is set and you earn **10 XP**.

---

## 5. Mock tests

- Lists assessments available to you (global + assigned by your placement cell).
- **Start test** → instructions → live test:
  - server-authoritative countdown (survives refresh / network drop)
  - question palette: answered / marked for review / not visited
  - autosave on every answer, submit confirmation, auto-submit at time end
- On submit: score, percentile, section scores, topic accuracy heatmap, time per
  question, strong/weak topics, and the earned **25 XP** (+ goal/streak celebration).
- Coding questions: language picker (Java, C, C++, Python, JavaScript), sample cases,
  Run / Submit, output + error display, time/memory limits (sandbox only — never on the API host).
- Lightweight proctoring (with consent): fullscreen enforcement, tab-switch counter,
  copy/paste blocked. Events are logged and **flag** the attempt, never auto-fail,
  unless the creator enabled strict mode.

---

## 6. Mock interviews

Setup: choose type (HR/behavioural · Technical · Project deep-dive · Managerial ·
Situational · Full simulation), difficulty **L1 Fundamentals → L5 Design**, duration
15/30/45 min, company style (service / product / startup), and mode **Text · Voice · Video**.

- The question set is built from the **job** (if practising for a posting) or the
  **role**, at the chosen level; software roles also get 27 DSA/programming prompts.
- One question at a time, follow-ups based on your answer, clarifications allowed;
  the rubric is never revealed mid-interview.
- Voice: browser speech-to-text; no mic → falls back to text. Video needs camera consent.
- Report: overall score, per-question score + model answer, strengths, weaknesses,
  top 5 improvement actions, filler-word and pace stats (voice), and a
  **Likely / Borderline / Unlikely** shortlist indicator. Earns **30 XP**.
- Recordings: retention 30 days by default, deletable any time.

---

## 7. Explore jobs

Tabs: **Jobs · Companies · My applications**.

Filters: search, field/industry (11), fresher vs experienced, work mode, employment
type, eligibility toggle; sorted by newest. Each card: company, title, package range
(`₹X LPA`), location, skills, CGPA cut-off, rounds, deadline.

Per job: **View details**, **Save** (stars it in the saved-jobs list),
**Apply** (uses your primary resume; you can attach an application note), and
**Prepare interview** (seeds the practice session from that posting).

Application states: applied → shortlisted → rejected; your own status is always visible
in My applications.

---

## 8. Placement probability

- Choose a role → probability % for that (candidate, role) pair.
- Breakdown radar/bar of the five weighted components: resume 25 · role fit 20 ·
  assessments 25 · interviews 20 · profile 10 (Super Admin can edit the weights;
  they must total 100).
- **Confidence** indicator Low / Medium / High based on how many components have data.
- Top 3 factors dragging the score down, and a **what-if** simulation (raise coding
  55→75 → probability 42%→58%).
- Weekly trend line from `placement_probability_snapshots`.
- Disclaimer: an estimate for guidance, not a promise. Gender, religion, caste, name,
  photo and region are never inputs; the model version is stored with each result.

---

## 9. Cross-cutting UI

| Element | Where | Does |
|---|---|---|
| **Ask AI** | header of every candidate screen | opens the grounded assistant (answers from your real scores/streak/missing skills), quick-reply chips, voice in/out, history stored server-side |
| Text-size **− / % / +** | header | 14–22 px root size, saved in `localStorage` |
| `+XP` toast | after any scored action | points: resume 20 · test 25 · interview 30 · coding 20 · roadmap task 10 · application 5 · profile 15 |
| Confetti banner | when the daily 30-XP goal completes | once per day |
| Streak milestones | 3/7/14/21/30/50/100 days | notification + toast |
| ☰ button (< 860 px) | header | opens the navigation drawer (this was the missing-navigation bug — fixed) |

---

## 10. Candidate API map (for testing with curl/Postman)

```
POST /api/v1/auth/login                 GET  /api/v1/me/dashboard
POST /api/v1/resumes                    POST /api/v1/resumes/:id/analyze
GET  /api/v1/resumes                    GET  /api/v1/me/role-fit
GET  /api/v1/me/skill-gap?role=         GET/POST /api/v1/me/roadmap
GET  /api/v1/tests                      POST /api/v1/tests/:id/start
POST /api/v1/tests/:id/submit           GET  /api/v1/tests/attempts/:id/report
POST /api/v1/interviews                 POST /api/v1/interviews/:id/answer
POST /api/v1/interviews/:id/finish      GET  /api/v1/interviews/:id/report
GET  /api/v1/question-bank/preview      GET  /api/v1/jobs
POST /api/v1/jobs/:id/apply             GET  /api/v1/saved-jobs
GET  /api/v1/me/placement-probability   POST /api/v1/me/placement-probability/simulate
GET  /api/v1/engagement/summary         POST /api/v1/assistant/chat
```

All require `Authorization: Bearer <accessToken>`; lists are paginated.
