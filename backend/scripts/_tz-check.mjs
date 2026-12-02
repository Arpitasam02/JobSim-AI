import pg from 'pg';

// Mirror the exact value postgresConnectionOptions builds for DATABASE_URL
// (no dotenv), so this matches what the seed and API actually send.
const { default: env } = await import('node:fs').then((fs) => ({
  default: fs.readFileSync(new URL('../.env', import.meta.url), 'utf8'),
}));
const url = env.split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const { postgresConnectionOptions } = await import('../src/postgres-connection.mjs');
const client = new pg.Client(postgresConnectionOptions(url));
await client.connect();
console.log('timezone:', (await client.query('SHOW timezone')).rows[0]);
console.log('DateStyle:', (await client.query('SHOW datestyle')).rows[0]);
console.log('server now:', (await client.query('SELECT now()::text AS n')).rows[0]);

// Per-candidate attempt counts for the 9 seeded candidates (candidate.10 is archived).
const rows = await client.query(`
  SELECT u.email, count(*)::int n,
         min(started_at)::text AS first, max(started_at)::text AS last
  FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
  WHERE u.email LIKE '%@example.test'
  GROUP BY u.email ORDER BY u.email
`);
console.log('per-candidate attempts:', JSON.stringify(rows.rows, null, 0));
// started_at HOURS(<0 means in the future relative to now())
const fut = await client.query(`
  SELECT count(*) FILTER (WHERE started_at > now())::int future,
         count(*) FILTER (WHERE started_at <= now())::int past
  FROM assessment_attempts
`);
console.log('future/past attempts:', JSON.stringify(fut.rows[0]));
await client.end();
