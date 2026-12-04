// Runs the seed twice against the database in backend/.env and prints the stable
// counts after each pass, so drift is visible without watching a 15-minute run.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const env = { ...process.env };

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
const read = async () => {
  const out = {};
  for (const [k, sql] of Object.entries(stableCounts)) out[k] = (await client.query(sql)).rows[0].n;
  return out;
};

const runSeed = (label) => {
  const started = Date.now();
  const result = spawnSync(process.execPath, ['../node_modules/tsx/dist/cli.mjs', 'scripts/seed.mjs'], {
    cwd: new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'),
    env, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024,
  });
  const output = `${result.stdout}\n${result.stderr}`;
  writeFileSync(new URL(`../${label.replace(/\s+/g, '-')}.out.txt`, import.meta.url), output);
  const line = output.split('\n').find((l) => l.includes('Seed complete'));
  if (result.status !== 0) {
    console.error(`tail:`);
    console.error(output.split('\n').filter(Boolean).slice(-8).join('\n'));
    throw new Error(`${label} seed exited with ${result.status} (signal ${result.signal})`);
  }
  return { seconds: ((Date.now() - started) / 1000).toFixed(0), line: line?.trim() };
};

const before = await read();
console.log('before:', JSON.stringify(before));
console.log('pass 1:', JSON.stringify(runSeed('pass 1')));
const first = await read();
console.log('after 1:', JSON.stringify(first));
console.log('pass 2:', JSON.stringify(runSeed('pass 2')));
const second = await read();
console.log('after 2:', JSON.stringify(second));

let drift = 0;
for (const k of Object.keys(stableCounts)) {
  if (first[k] !== second[k]) { drift += 1; console.error(`DRIFT ${k}: ${before[k]} -> ${first[k]} -> ${second[k]}`); }
}
console.log(drift === 0 ? 'IDEMPOTENT: both passes identical' : `${drift} DRIFTED`);
await client.end();
process.exit(drift === 0 ? 0 : 1);
