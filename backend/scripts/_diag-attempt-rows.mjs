import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const perCandidate = await client.query(`
  SELECT u.email, count(*)::int n, count(DISTINCT a.started_at)::int distinct_started
  FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
  GROUP BY u.email ORDER BY n DESC LIMIT 5
`);
console.log(JSON.stringify(perCandidate.rows, null, 1));
const rows = await client.query(`
  SELECT a.started_at::text AS s, extract(epoch FROM a.started_at)::text AS e, a.total_score::text AS score
  FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
  WHERE u.email = 'candidate.1@example.test' ORDER BY a.started_at
`);
console.log(JSON.stringify(rows.rows, null, 1));
await client.end();
