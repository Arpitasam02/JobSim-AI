import fs from 'node:fs';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

const url = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const client = new pg.Client(postgresConnectionOptions(url));
await client.connect();

const email = 'candidate.1@example.test';
const attempts = await client.query(
  `SELECT started_at::text, total_score, status FROM assessment_attempts a
   JOIN users u ON u.id = a.candidate_id WHERE u.email = $1 ORDER BY started_at`, [email],
);
console.log('candidate.1 attempts:', JSON.stringify(attempts.rows));

// Take the exact stored value back out as a JS Date and ask what starts with it.
const first = await client.query(
  `SELECT started_at FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
   WHERE u.email = $1 ORDER BY started_at LIMIT 1`, [email],
);
const ts = first.rows[0].started_at;
console.log('first as Date:', ts.toISOString(), '| ms:', ts.getTime(), '| offtime:', ts.getTimezoneOffset());

const match = await client.query(
  `SELECT count(*)::int n FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
   WHERE u.email = $1 AND started_at = $2`, [email, ts],
);
console.log('rows matching that exact value:', match.rows[0].n);

const sameMs = await client.query(
  `SELECT count(*)::int n FROM assessment_attempts
   WHERE date_trunc('milliseconds', started_at) = date_trunc('milliseconds', $1::timestamptz)`,
  [ts.toISOString()],
);
console.log('rows matching at millisecond precision:', sameMs.rows[0].n);

const phase = await client.query('SHOW timezone');
console.log('session timezone:', phase.rows[0]);
console.log('pg pg-connection-string:', (await import('pg-connection-string')).parse(url).host);
await client.end();
