// Idempotency regression test for the seed: runs the seed twice and asserts the
// workspace data does not multiply, plus that every role has usable data.
//
//   SEED_USER_PASSWORD=... node ../node_modules/tsx/dist/cli.mjs scripts/verify-seed-idempotency.mjs
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const root = fileURLToPath(new URL('..', import.meta.url));

const runSeed = () => {
  const started = Date.now();
  const result = spawnSync(process.execPath, ['../node_modules/tsx/dist/cli.mjs', 'scripts/seed.mjs'], {
    cwd: root, encoding: 'utf8',
    // A hosted database (e.g. Neon) needs well over the 1s spawnSync default.
    timeout: Number(process.env.SEED_TIMEOUT_MS ?? 1_800_000),
  });
  const output = `${result.stdout}${result.stderr}`;
  const summary = output.split('\n').find((line) => line.includes('Seed complete'));
  if (result.error) {
    console.error(`seed could not complete: ${result.error.message}`);
    throw result.error;
  }
  if (result.status !== 0) {
    console.error(output.split('\n').filter((line) => /error|failed/i.test(line)).join('\n'));
    throw new Error(`seed exited with ${result.status}`);
  }
  return { seconds: ((Date.now() - started) / 1000).toFixed(1), summary };
};

// Counts that must be identical across two runs. Volatile tables (audit logs,
// access events from running this check itself) are excluded.
const stableCounts = {
  users: 'SELECT count(*)::int n FROM users',
  candidate_profiles: "SELECT count(*)::int n FROM candidate_profiles WHERE institution_id IS NOT NULL",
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

const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const readCounts = async () => {
  const out = {};
  for (const [label, sql] of Object.entries(stableCounts)) out[label] = (await client.query(sql)).rows[0].n;
  return out;
};

const before = await readCounts();
console.log('run 1:', runSeed());
const first = await readCounts();
console.log('run 2:', runSeed());
const second = await readCounts();

let failures = 0;
for (const label of Object.keys(stableCounts)) {
  const [start, one, two] = [before[label], first[label], second[label]];
  if (one !== two) {
    failures += 1;
    console.error(`  DRIFT ${label}: ${start} -> ${one} -> ${two}`);
  } else {
    console.log(`  stable ${label}: ${start} -> ${one} -> ${two}`);
  }
}

// Every role must have usable workspace data, not just accounts.
const checks = {
  'candidates with an analyzed resume': "SELECT count(DISTINCT r.candidate_id)::int n FROM resumes r JOIN resume_versions rv ON rv.resume_id = r.id JOIN resume_analyses a ON a.resume_version_id = rv.id",
  'candidates with attempts': 'SELECT count(DISTINCT candidate_id)::int n FROM assessment_attempts',
  'candidates with completed interviews': "SELECT count(DISTINCT candidate_id)::int n FROM interview_sessions WHERE status = 'completed'",
  'candidates with roadmap tasks': 'SELECT count(DISTINCT p.candidate_id)::int n FROM roadmap_tasks t JOIN skill_gap_plans p ON p.id = t.plan_id',
  'placement users with scope': 'SELECT count(*)::int n FROM placement_institutions',
  'mentors with mentees': 'SELECT count(DISTINCT mentor_id)::int n FROM mentor_assignments WHERE status = $1',
  'recruiters with companies': 'SELECT count(DISTINCT user_id)::int n FROM company_members',
  'open jobs': "SELECT count(*)::int n FROM jobs WHERE status = 'open'",
  'companies with a drive': 'SELECT count(DISTINCT job_id)::int n FROM placement_drives',
  'scoring_weights total': "SELECT (value->>'resume')::int + (value->>'roleFit')::int + (value->>'assessments')::int + (value->>'interviews')::int + (value->>'profile')::int n FROM platform_settings WHERE key = 'scoring_weights'",
};
for (const [label, sql] of Object.entries(checks)) {
  const { n } = (await client.query(sql, label.includes('mentors') ? ['active'] : [])).rows[0];
  if (n > 0) console.log(`  ok   ${label}: ${n}`);
  else { failures += 1; console.error(`  FAIL ${label}: ${n}`); }
}

await client.end();
console.log(failures === 0 ? '\nIDEMPOTENT AND COMPLETE' : `\n${failures} PROBLEM(S)`);
process.exit(failures === 0 ? 0 : 1);
