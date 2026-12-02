import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const toLocalDate = (date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};
const dayOffset = (days) => toLocalDate(new Date(Date.now() + days * 24 * 60 * 60 * 1000));
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const zone = await client.query('SHOW TIMEZONE');
console.log('db timezone:', zone.rows[0].TimeZone);
const ids = await client.query(`
  SELECT u.id, u.email, row_number() OVER (ORDER BY u.email) - 1 AS seed_index
  FROM users u LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
  WHERE u.email ~ '^candidate\\.[0-9]+@example\\.test$' AND cp.institution_id IS NOT NULL
    AND u.suspended_at IS NULL
  ORDER BY u.email
`);
for (const { id, email, seed_index } of ids.rows) {
  const offset = Number(seed_index);
  const rows = await client.query(
    "SELECT started_at::text s, to_char(started_at, 'YYYY-MM-DD') d FROM assessment_attempts WHERE candidate_id = $1 ORDER BY started_at",
    [id],
  );
  const attempts = offset % 4 === 3 ? 1 : 2;
  const targets = Array.from({ length: attempts }, (_, attempt) => dayOffset(-(60 - offset * 3 - attempt * 10)));
  console.log(email.padEnd(30), 'has:', rows.rows.map((r) => r.d).join(','), '| targets:', targets.join(','));
}
await client.end();
