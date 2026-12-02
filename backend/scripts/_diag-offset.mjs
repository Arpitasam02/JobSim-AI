import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const target = "2026-10-02T06:48:24.910Z";
const c1 = await client.query("SELECT id FROM users WHERE email = 'candidate.1@example.test'");
const id = c1.rows[0].id;
const result = await client.query(
  `UPDATE assessment_attempts SET started_at = $2
   WHERE id = (SELECT id FROM assessment_attempts WHERE candidate_id = $1 ORDER BY started_at LIMIT 1 OFFSET $3)`,
  [id, target, 0],
);
console.log('rowCount:', result.rowCount);
const after = await client.query(
  "SELECT started_at::text s, id FROM assessment_attempts WHERE candidate_id = $1 ORDER BY started_at",
  [id],
);
console.log(JSON.stringify(after.rows, null, 1));
await client.end();
