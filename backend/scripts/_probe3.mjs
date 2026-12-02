import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const odd = await client.query("SELECT table_name FROM information_schema.columns WHERE column_name = 'graduation_year' OR column_name = 'eligible_branches' ORDER BY 1");
const migrations = await client.query('SELECT filename FROM schema_migrations ORDER BY filename');
const checks = [
  ['users', 'SELECT count(*)::int n FROM users'],
  ['resumes', 'SELECT count(*)::int n FROM resumes'],
  ['resume_analyses', 'SELECT count(*)::int n FROM resume_analyses'],
  ['assessments', 'SELECT count(*)::int n FROM assessments'],
  ['attempts', 'SELECT count(*)::int n FROM assessment_attempts'],
  ['interviews', 'SELECT count(*)::int n FROM interview_sessions'],
  ['jobs', 'SELECT count(*)::int n FROM jobs'],
  ['applications', 'SELECT count(*)::int n FROM applications'],
  ['outcomes', 'SELECT count(*)::int n FROM outcome_records'],
  ['resume_reviews', 'SELECT count(*)::int n FROM resume_reviews'],
  ['audit_logs', 'SELECT count(*)::int n FROM audit_logs'],
  ['access_events', 'SELECT count(*)::int n FROM user_access_events'],
  ['companies', 'SELECT count(*)::int n FROM company_profiles'],
  ['questions', 'SELECT count(*)::int n FROM questions'],
];
const out = {};
for (const [label, sql] of checks) {
  const r = await client.query(sql);
  out[label] = r.rows[0].n;
}
console.log('migrations:', migrations.rows.map((r) => r.filename).join(', '));
console.log('tables with conflicting columns:', odd.rows.map((r) => r.table_name).join(', '));
console.log('counts:', JSON.stringify(out));
const jobMsg = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'jobs' AND column_name IN ('package_min','experience_level','rounds','graduation_years','eligible_branches')");
console.log('jobs columns:', jobMsg.rows.map((r) => r.column_name).join(', '));
const val = await client.query("SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint WHERE conrelid = 'placement_drives'::regclass");
console.log('placement_drives constraints:', val.rows.map((r) => r.conname).join(', '));
await client.end();
