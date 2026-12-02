import fs from 'node:fs';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

const url = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const client = new pg.Client(postgresConnectionOptions(url));
await client.connect();

const attempts = await client.query(`
  SELECT a.candidate_id, u.email, u.name, u.suspended_at IS NOT NULL AS suspended,
         count(*)::int n, min(a.started_at)::text first, max(a.started_at)::text last
  FROM assessment_attempts a LEFT JOIN users u ON u.id = a.candidate_id
  GROUP BY a.candidate_id, u.email, u.name, u.suspended_at ORDER BY n DESC
`);
console.log('attempt owners:', JSON.stringify(attempts.rows, null, 1));

const candidates = await client.query(`
  SELECT u.id, u.email, u.name, u.created_at::text, u.suspended_at IS NOT NULL AS suspended,
         (SELECT count(*) FROM candidate_profiles cp WHERE cp.user_id = u.id) profiles,
         (SELECT count(*) FROM assessment_attempts a WHERE a.candidate_id = u.id) attempts
  FROM users u WHERE u.email LIKE '%@example.test' AND u.email LIKE 'candidate%'
  ORDER BY u.email
`);
console.log('candidate accounts:', JSON.stringify(candidates.rows, null, 1));
await client.end();
