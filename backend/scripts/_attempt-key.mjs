import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();

const idx = await client.query("SELECT indexdef FROM pg_indexes WHERE tablename = 'assessment_attempts'");
for (const row of idx.rows) console.log(row.indexdef);
const col = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='assessment_attempts' AND column_name='started_at'");
console.log('started_at column:', JSON.stringify(col.rows));

const rows = await client.query(`
  SELECT to_char(started_at, 'YYYY-MM-DD HH24:MI:SS.US+TZH:TZM') AS precise, started_at::text AS text
  FROM assessment_attempts ORDER BY started_at DESC LIMIT 4
`);
for (const r of rows.rows) console.log(`precise=${r.precise}  text=${r.text}`);

const msAligned = await client.query("SELECT count(*)::int total, count(*) FILTER (WHERE date_trunc('milliseconds', started_at) = started_at)::int aligned FROM assessment_attempts");
console.log('ms aligned:', JSON.stringify(msAligned.rows[0]));
await client.end();
