import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const counts = {
  users: 'SELECT count(*)::int n FROM users',
  students: "SELECT count(*)::int n FROM candidate_profiles WHERE institution_id IS NOT NULL",
  resumes: 'SELECT count(*)::int n FROM resumes',
  analyses: 'SELECT count(*)::int n FROM resume_analyses',
  attempts: 'SELECT count(*)::int n FROM assessment_attempts',
  interviews: 'SELECT count(*)::int n FROM interview_sessions',
  applications: 'SELECT count(*)::int n FROM applications',
  reviews: 'SELECT count(*)::int n FROM resume_reviews',
  drives: 'SELECT count(*)::int n FROM placement_drives',
  jobs: "SELECT count(*)::int n FROM jobs WHERE status = 'open'",
  notifications: 'SELECT count(*)::int n FROM notifications',
  outcomes: 'SELECT count(*)::int n FROM outcome_records',
};
for (const [label, sql] of Object.entries(counts)) {
  console.log(`${label}: ${(await client.query(sql)).rows[0].n}`);
}
const sources = await client.query("SELECT DISTINCT left(source, 60) AS source FROM practice_activity_log");
console.log('activity sources:', sources.rows.map((row) => row.source).join(' | '));
const interviewsByStatus = await client.query("SELECT status, count(*)::int n FROM interview_sessions GROUP BY status");
console.log('interviews by status:', JSON.stringify(interviewsByStatus.rows));
await client.end();
