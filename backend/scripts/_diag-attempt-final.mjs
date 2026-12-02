import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const per = await client.query(`
  SELECT u.email, count(*)::int n FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
  GROUP BY u.email ORDER BY u.email
`);
console.log('per candidate:', JSON.stringify(per.rows.map((r) => `${r.email}=${r.n}`)));
const bad = await client.query(`
  SELECT count(*)::int n FROM assessment_attempts WHERE submitted_at < started_at OR deadline_at < started_at
`);
console.log('inconsistent timestamps:', bad.rows[0].n);
const answers = await client.query('SELECT count(*)::int n FROM attempt_answers');
console.log('attempt_answers:', answers.rows[0].n);
await client.end();
