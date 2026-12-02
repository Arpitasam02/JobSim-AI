import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();

const { rows } = await client.query(`
  SELECT pid, state, wait_event_type, wait_event, now() - query_start AS duration,
         left(regexp_replace(query, '\\s+', ' ', 'g'), 160) AS q
  FROM pg_stat_activity
  WHERE datname = current_database() AND pid <> pg_backend_pid()
  ORDER BY duration DESC NULLS LAST
  LIMIT 15
`);
for (const row of rows) {
  console.log(`${row.pid} | ${row.state} | ${row.wait_event_type ?? '-'}/${row.wait_event ?? '-'} | ${row.duration?.toString?.() ?? '-'}`);
  console.log(`   ${row.q}`);
}
await client.end();
