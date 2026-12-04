// Reads the same stable counts the idempotency harness compares, so three
// consecutive seed passes can be shown to leave the workspace unchanged.
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });

const stableCounts = {
  users: 'SELECT count(*)::int n FROM users',
  candidate_profiles: 'SELECT count(*)::int n FROM candidate_profiles WHERE institution_id IS NOT NULL',
  resumes: 'SELECT count(*)::int n FROM resumes',
  resume_versions: 'SELECT count(*)::int n FROM resume_versions',
  resume_analyses: 'SELECT count(*)::int n FROM resume_analyses',
  role_fit_results: 'SELECT count(*)::int n FROM role_fit_results',
  attempts: 'SELECT count(*)::int n FROM assessment_attempts',
  attempt_answers: 'SELECT count(*)::int n FROM attempt_answers',
  interviews: 'SELECT count(*)::int n FROM interview_sessions',
  interview_answers: 'SELECT count(*)::int n FROM interview_answers',
  interview_evaluations: 'SELECT count(*)::int n FROM interview_evaluations',
  applications: 'SELECT count(*)::int n FROM applications',
  shortlist_decisions: 'SELECT count(*)::int n FROM shortlist_decisions',
  outcomes: 'SELECT count(*)::int n FROM outcome_records',
  roadmap_tasks: 'SELECT count(*)::int n FROM roadmap_tasks',
  resume_reviews: 'SELECT count(*)::int n FROM resume_reviews',
  notifications: 'SELECT count(*)::int n FROM notifications',
  practice_log: 'SELECT count(*)::int n FROM practice_activity_log',
  drives: 'SELECT count(*)::int n FROM placement_drives',
  companies: 'SELECT count(*)::int n FROM company_profiles',
  jobs: 'SELECT count(*)::int n FROM jobs',
  placement_scopes: 'SELECT count(*)::int n FROM placement_institutions',
  mentor_assignments: 'SELECT count(*)::int n FROM mentor_assignments',
  settings: 'SELECT count(*)::int n FROM platform_settings',
};

const roleChecks = {
  'candidates with analyzed resume': "SELECT count(DISTINCT r.candidate_id)::int n FROM resumes r JOIN resume_versions rv ON rv.resume_id = r.id JOIN resume_analyses a ON a.resume_version_id = rv.id",
  'candidates with attempts': 'SELECT count(DISTINCT candidate_id)::int n FROM assessment_attempts',
  'candidates with completed interviews': "SELECT count(DISTINCT candidate_id)::int n FROM interview_sessions WHERE status = 'completed'",
  'candidates with roadmap tasks': 'SELECT count(DISTINCT p.candidate_id)::int n FROM roadmap_tasks t JOIN skill_gap_plans p ON p.id = t.plan_id',
  'placement users with scope': 'SELECT count(*)::int n FROM placement_institutions',
  'mentors with mentees': "SELECT count(DISTINCT mentor_id)::int n FROM mentor_assignments WHERE status = 'active'",
  'recruiters with companies': 'SELECT count(DISTINCT user_id)::int n FROM company_members',
  'open jobs': "SELECT count(*)::int n FROM jobs WHERE status = 'open'",
  'drives created': 'SELECT count(*)::int n FROM placement_drives',
  'scoring_weights total': "SELECT (value->>'resume')::int + (value->>'roleFit')::int + (value->>'assessments')::int + (value->>'interviews')::int + (value->>'profile')::int n FROM platform_settings WHERE key = 'scoring_weights'",
};

const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const counts = {};
for (const [label, sql] of Object.entries(stableCounts)) counts[label] = (await client.query(sql)).rows[0].n;
const checks = {};
for (const [label, sql] of Object.entries(roleChecks)) checks[label] = (await client.query(sql)).rows[0].n;
await client.end();

// Print one JSON line the caller can diff between passes.
console.log(JSON.stringify({ counts, checks }));
