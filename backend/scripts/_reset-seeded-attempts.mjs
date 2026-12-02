import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();

// Attempts written by the seed live on the rounds that `dayOffset(-(60 - ...))`
// produces: whole days away from "now". Remove exactly those (plus their
// children) and leave anything the API recorded.
const seededAttempts = await client.query(`
  SELECT id FROM assessment_attempts
  WHERE abs(extract(epoch FROM now() - started_at) / 86400 - round(extract(epoch FROM now() - started_at) / 86400)) < 0.02
`);
console.log('seeded attempt rows found:', seededAttempts.rowCount);
const ids = seededAttempts.rows.map((row) => row.id);
if (ids.length) {
  await client.query('DELETE FROM attempt_answers WHERE attempt_id = ANY($1::uuid[])', [ids]);
  await client.query('DELETE FROM attempt_question_order WHERE attempt_id = ANY($1::uuid[])', [ids]);
  await client.query('DELETE FROM assessment_attempts WHERE id = ANY($1::uuid[])', [ids]);
  console.log('removed seeded attempts; remaining attempts:',
    (await client.query('SELECT count(*)::int n FROM assessment_attempts')).rows[0].n);
}
await client.end();
