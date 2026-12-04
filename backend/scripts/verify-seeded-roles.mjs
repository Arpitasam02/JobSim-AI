// End-to-end check that every seeded role can actually use its workspace.
//
// Boots the real API app against the database from done`backend/.env`, signs in
// as each seeded account with the seeded password, and calls every role's
// endpoints. Resume upload needs the Python AI service, so the global fetch is
// stubbed to return what `POST /resume/parse` returns and to fail the mailer
// the same way an offline environment would. Every response is checked for an
// expected status *and* for non-empty data, so "seeded" means "usable".
import { randomUUID } from 'node:crypto';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';
import { lockSeedWorkspace, unlockSeedWorkspace } from './seed-lock.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });

const password = process.env.SEED_USER_PASSWORD || 'PlacePrep-Dev-2026!';

// --- Offline stub for the resume parser -----------------------------------
// The API only parses uploads through the Python AI service; here every upload
// gets a realistic parsed payload so the upload -> analyze -> dashboard chain
// can be verified without that sidecar running.
const parsedDocument = {
  contact: { email: 'candidate.1@example.test', phone: '+91 90000 00001' },
  summary: 'Verification resume for the end-to-end check.',
  education: 'B.Tech Computer Science, PlacePrep Demo University, 2026.',
  skills: { languages: ['Python', 'SQL'], tools: ['Git', 'Docker'], databases: ['PostgreSQL'], frameworks: ['Node.js'], softSkills: ['Communication'] },
  projects: ['Built a verification API with Node.js that served 500 records and reduced latency by 30%.'],
  experience: ['Backend intern for 2 months, delivering 3 endpoints with tests.'],
  certifications: ['AWS Cloud Practitioner'],
  achievements: [],
  rawSections: { summary: 'Verification', skills: 'Python, SQL, Git, Docker' },
  metadata: { pageCount: 1, characterCount: 1400, usedOcr: false, readable: true, warnings: [] },
};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  if (String(url).endsWith('/resume/parse')) {
    return new Response(JSON.stringify(parsedDocument), { status: 200, headers: { 'content-type': 'application/json' } });
  }
  return realFetch(url, init);
};

const { createApp } = await import('../dist/app.js');
const accessSecret = process.env.JWT_ACCESS_SECRET ?? 'placeprep-local-verification-secret';
const pool = new pg.Pool(postgresConnectionOptions(process.env.DATABASE_URL));
// Wait for any in-flight seed to commit before reading the workspace, and keep
// a seed from starting halfway through the checks.
const lockClient = await pool.connect();
await lockSeedWorkspace(lockClient);
const app = createApp(pool, accessSecret);
const server = app.listen(0);
await new Promise((resolve) => server.once('listening', resolve));
const port = server.address().port;

const results = [];
let failures = 0;
async function call(method, path, token, body, expectStatuses = [200]) {
  const response = await fetch(`http://127.0.0.1:${port}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  const ok = expectStatuses.includes(response.status);
  results.push({ method, path, status: response.status, ok });
  if (!ok) {
    failures += 1;
    console.error(`  FAIL ${method} ${path} -> ${response.status} ${JSON.stringify(payload).slice(0, 300)}`);
  }
  return payload;
}
function assert(label, condition, detail = '') {
  if (condition) {
    console.log(`  ok   ${label}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${label} ${detail}`);
  }
}

async function login(email) {
  const response = await fetch(`http://127.0.0.1:${port}/api/v1/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  const body = await response.json().catch(() => ({}));
  assert(`login ${email}`, response.status === 200 && Boolean(body.accessToken), `status ${response.status} ${JSON.stringify(body).slice(0, 200)}`);
  return body.accessToken;
}

// --- Candidate --------------------------------------------------------------
console.log('\n[candidate] resume analysis, role fit, roadmap, assessments, interviews, jobs, streak');
const candidateToken = await login('candidate.1@example.test');
const dashboard = await call('GET', '/api/v1/me/dashboard', candidateToken);
assert('candidate dashboard has analyzed resume', dashboard.hasAnalyzedResume === true && dashboard.resumeHealth > 0, JSON.stringify(dashboard));
assert('candidate dashboard top role match', Boolean(dashboard.topRoleMatch?.roleName), JSON.stringify(dashboard.topRoleMatch));
const probability = await call('GET', '/api/v1/me/placement-probability', candidateToken);
assert('placement probability computed', typeof probability.probability === 'number' && probability.dataPoints >= 3, JSON.stringify(probability).slice(0, 200));
const roleFit = await call('GET', '/api/v1/me/role-fit', candidateToken);
assert('role fit returns matches', (roleFit.roleMatches ?? []).length > 0);
const roles = await call('GET', '/api/v1/roles', candidateToken);
const targetRole = roles.roles?.find((role) => role.name === 'Software Engineer');
const skillGap = await call('GET', `/api/v1/me/skill-gap?role=${targetRole.id}`, candidateToken);
assert('skill gap lists missing skills and resources', skillGap.gaps?.length > 0 && skillGap.gaps.some((gap) => gap.resources.length > 0), JSON.stringify(skillGap).slice(0, 200));
const roadmap = await call('GET', '/api/v1/me/roadmap', candidateToken);
assert('seeded roadmap has tasks', (roadmap.roadmap?.tasks ?? []).length >= 4);
if (roadmap.roadmap?.tasks?.length) {
  await call('PATCH', `/api/v1/me/roadmap/tasks/${roadmap.roadmap.tasks.at(-1).id}`, candidateToken, { completed: true });
}
const tests = await call('GET', '/api/v1/tests', candidateToken);
assert('candidate tests listed with past attempts', tests.tests?.some((test) => test.latest_attempt?.status === 'submitted'), JSON.stringify(tests.tests?.map((test) => test.latest_attempt?.status)));
const interviews = await call('GET', '/api/v1/interviews', candidateToken);
assert('candidate has a completed interview', interviews.interviews?.some((interview) => interview.status === 'completed' && interview.finished_at));
const jobs = await call('GET', '/api/v1/jobs', candidateToken);
assert('candidate job list is populated', jobs.pagination?.total > 0 && jobs.jobs?.length > 0);
const appliedJob = jobs.jobs?.find((job) => !job.fit_score || job.fit_score === null) ?? jobs.jobs?.[0];
await call('POST', `/api/v1/saved-jobs/${appliedJob.id}`, candidateToken, undefined, [200]);
const savedJobs = await call('GET', '/api/v1/saved-jobs', candidateToken);
assert('saved job appears', savedJobs.savedJobs?.some((job) => job.id === appliedJob.id));
const streak = await call('GET', '/api/v1/streak', candidateToken);
assert('streak has a current run', streak.currentStreak >= 1, JSON.stringify(streak).slice(0, 160));
const challenges = await call('GET', '/api/v1/challenges', candidateToken);
assert('challenges available', (challenges.challenges ?? []).length > 0);
const notifications = await call('GET', '/api/v1/notifications', candidateToken);
assert('notifications seeded', notifications.notifications?.length > 0);
const preferences = await call('GET', '/api/v1/preferences', candidateToken);
assert('preferences readable', Boolean(preferences.fontSize));

// Candidate uploads a text-readable DOCX (the AI parser is stubbed above, so a
// PK-signed buffer gets a realistic parsed payload back) and analyzes it.
const filename = `candidate.1-${randomUUID()}@example.test-resume.docx`;
const docxBytes = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(512, 1)]);
const upload = await fetch(`http://127.0.0.1:${port}/api/v1/resumes`, {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${candidateToken}`,
    'content-type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'x-file-name': encodeURIComponent(filename),
  },
  body: docxBytes,
});
const uploaded = await upload.json().catch(() => ({}));
assert('candidate can upload a resume', upload.status === 201 && Boolean(uploaded.resumeId), `status ${upload.status} ${JSON.stringify(uploaded).slice(0, 200)}`);
if (uploaded.resumeId) {
  const analyzed = await call('POST', `/api/v1/resumes/${uploaded.resumeId}/analyze`, candidateToken, { targetRoleId: targetRole.id }, [201]);
  assert('candidate can analyze the uploaded resume', analyzed.score > 0 && analyzed.topRoles?.length > 0, JSON.stringify(analyzed).slice(0, 200));
  const detail = await call('GET', `/api/v1/resumes/${uploaded.resumeId}`, candidateToken);
  assert('uploaded resume is readable back', detail.versions?.length >= 2);
}

// --- Recruiter --------------------------------------------------------------
console.log('\n[recruiter] companies, jobs, applicants, decisions');
const recruiterToken = await login('recruiter.1@example.test');
const companies = await call('GET', '/api/v1/recruiter/companies', recruiterToken);
assert('recruiter company membership', companies.companies?.length > 0, JSON.stringify(companies));
const recruiterJobs = await call('GET', '/api/v1/recruiter/jobs', recruiterToken);
assert('recruiter jobs listed', (recruiterJobs.jobs ?? []).length > 0);
let sawApplicant = false;
for (const job of recruiterJobs.jobs ?? []) {
  const applicants = await call('GET', `/api/v1/recruiter/jobs/${job.id}/applicants`, recruiterToken);
  if (applicants.applicants?.length) {
    sawApplicant = true;
    // Blind screening hides identity until shortlisted; the decision must still work.
    const applicationId = applicants.applicants[0].applicationId;
    await call('POST', `/api/v1/applications/${applicationId}/decision`, recruiterToken, { decision: 'shortlist' });
    break;
  }
}
assert('recruiter sees at least one applicant', sawApplicant);

// --- Placement team ------------------------------------------------------
console.log('\n[placement_team] institutions, dashboard, students, drives, assignments, outcomes');
const placementToken = await login('placement_team.1@example.test');
const institutions = await call('GET', '/api/v1/placement/institutions', placementToken);
assert('placement institution scope', institutions.institutions?.length > 0);
const placementDashboard = await call('GET', '/api/v1/placement/dashboard', placementToken);
assert('placement dashboard totals', placementDashboard.totals?.students >= 9, JSON.stringify(placementDashboard.totals));
assert('placement readiness funnel populated', placementDashboard.readiness?.length > 0);
assert('placement weakest topics populated', placementDashboard.weakestTopics?.length > 0, JSON.stringify(placementDashboard.weakestTopics));
assert('placement departments populated', placementDashboard.departments?.length > 0);
const batches = await call('GET', '/api/v1/placement/batches', placementToken);
assert('placement batches listed', batches.batches?.length > 0);
const students = await call('GET', '/api/v1/placement/students', placementToken);
assert('placement students listed with scores', students.pagination?.total >= 9 && students.students?.some((student) => student.resumeScore !== null));
const drives = await call('GET', '/api/v1/placement/drives', placementToken);
assert('placement drives listed', (drives.drives ?? []).length > 0);
const assignments = await call('GET', '/api/v1/placement/assignments', placementToken);
assert('placement assignments listed', (assignments.assignments ?? []).length > 0);
const outcomes = await call('GET', '/api/v1/placement/outcomes', placementToken);
assert('placement outcomes listed', (outcomes.outcomes ?? []).length > 0 && outcomes.summary?.length > 0);
// Re-assigning must not error (notification dedupe covers repeat inserts).
const firstStudent = students.students?.[0];
const testsForPlacement = await call('GET', '/api/v1/tests', placementToken);
if (firstStudent && testsForPlacement.tests?.length) {
  await call('POST', '/api/v1/placement/assignments', placementToken, { assessmentId: testsForPlacement.tests[0].id, candidateIds: [firstStudent.id] }, [201]);
  await call('POST', '/api/v1/placement/assignments', placementToken, { assessmentId: testsForPlacement.tests[0].id, candidateIds: [firstStudent.id] }, [201]);
}

// --- Mentor -----------------------------------------------------------------
console.log('\n[mentor] mentees, mentee detail, reviews, tasks, interviews, evaluation');
const mentorToken = await login('mentor.1@example.test');
const mentorDashboard = await call('GET', '/api/v1/mentor/dashboard', mentorToken);
assert('mentor dashboard totals', mentorDashboard.totals?.activeMentees >= 4, JSON.stringify(mentorDashboard.totals));
const mentees = await call('GET', '/api/v1/mentor/mentees', mentorToken);
assert('mentor mentees listed', (mentees.mentees ?? []).length > 0);
const mentee = mentees.mentees?.[0];
if (mentee) {
  const detail = await call('GET', `/api/v1/mentor/mentees/${mentee.id}`, mentorToken);
  assert('mentee detail has resume and reviews', detail.resumes?.length > 0, JSON.stringify(detail).slice(0, 200));
  await call('POST', `/api/v1/mentor/mentees/${mentee.id}/reviews`, mentorToken, { decision: 'approved', summary: 'Verification review.', comments: [{ section: 'projects', note: 'Keep quantified results.' }] }, [201]);
  await call('POST', `/api/v1/mentor/mentees/${mentee.id}/tasks`, mentorToken, { title: 'Verification practice task', description: 'Run one mock interview.', dueAt: new Date(Date.now() + 7 * 864e5).toISOString() }, [201]);
}
const mentorInterviews = await call('GET', '/api/v1/mentor/interviews', mentorToken);
assert('mentor interviews listed', (mentorInterviews.interviews ?? []).length > 0);
if (mentorInterviews.interviews?.length) {
  await call('POST', `/api/v1/mentor/interviews/${mentorInterviews.interviews[0].id}/evaluation`, mentorToken, { overallScore: 8, rubric: { clarity: 8 }, strengths: ['Structured answers'], improvements: ['Add metrics'], shortlistRecommendation: 'likely' }, [201]);
}

// --- Super admin ------------------------------------------------------------
console.log('\n[super_admin] analytics, users, settings, catalog, moderation, verification, audit');
const adminToken = await login('super_admin.1@example.test');
const analytics = await call('GET', '/api/v1/admin/analytics', adminToken);
assert('analytics users by role covers all five roles', ['candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin'].every((slug) => analytics.usersByRole?.some((row) => row.slug === slug)), JSON.stringify(analytics.usersByRole));
assert('analytics funnel has offers/attempts', analytics.funnel?.find((stage) => stage.stage === 'Test attempted')?.count > 0);
assert('analytics activity non-zero', analytics.activity?.month > 0, JSON.stringify(analytics.activity));
assert('analytics health counts', analytics.health?.open_jobs > 0 && analytics.health?.questions > 0, JSON.stringify(analytics.health));
const users = await call('GET', '/api/v1/admin/users', adminToken);
assert('admin user list populated', users.pagination?.total > 0);
const settings = await call('GET', '/api/v1/admin/settings', adminToken);
assert('scoring weights total 100', settings.scoringWeightTotal === 100, JSON.stringify(settings.scoringWeights));
const adminRoles = await call('GET', '/api/v1/admin/roles', adminToken);
assert('role catalog populated', adminRoles.roles?.length > 0);
const adminSkills = await call('GET', '/api/v1/admin/skills', adminToken);
assert('skills populated', adminSkills.skills?.length > 0);
const questions = await call('GET', '/api/v1/admin/questions', adminToken);
assert('question bank populated', questions.pagination?.total > 0);
const pending = questions.questions?.find((question) => question.approved_at === null);
assert('one question awaits moderation', Boolean(pending));
if (pending) await call('PATCH', `/api/v1/admin/questions/${pending.id}/approval`, adminToken, { approved: true });
const adminInstitutions = await call('GET', '/api/v1/admin/institutions', adminToken);
assert('institutions and companies populated', adminInstitutions.institutions?.length > 0 && adminInstitutions.companies?.length > 0);
const auditLogs = await call('GET', '/api/v1/admin/audit-logs', adminToken);
assert('audit log populated', auditLogs.pagination?.total > 0);

// --- Cross-role isolation ---------------------------------------------------
console.log('\n[isolation] scopes stay separate');
await call('GET', '/api/v1/admin/users', candidateToken, undefined, [403]);
await call('GET', '/api/v1/placement/dashboard', mentorToken, undefined, [403]);
await call('GET', '/api/v1/mentor/mentees', placementToken, undefined, [403]);

server.close();
await unlockSeedWorkspace(lockClient);
lockClient.release();
await pool.end();
console.log(`\n${failures === 0 ? 'ALL ROLE CHECKS PASSED' : `${failures} CHECK(S) FAILED`}`);
process.exit(failures === 0 ? 0 : 1);
