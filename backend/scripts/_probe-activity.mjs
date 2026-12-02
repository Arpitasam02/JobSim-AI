import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const rows = await client.query(`
  SELECT pid, state, wait_event_type, wait_event, xact_start,
    now() - xact_start AS xact_age, left(query, 120) AS query
  FROM pg_stat_activity
  WHERE datname = current_database() AND pid <> pg_backend_pid()
  ORDER BY xact_start NULLS LAST`);
for (const row of rows.rows) {
  console.log(`${row.pid} ${row.state} ${row.wait_event_type ?? ''}/${row.wait_event ?? ''} age=${row.xact_age} :: ${row.query}`);
}
const locks = await client.query(`
  SELECT blocked.pid AS blocked_pid, blocking.pid AS blocking_pid, left(blocked.query, 80) AS blocked_query
  FROM pg_stat_activity blocked
  JOIN pg_stat_activity blocking ON blocking.pid = ANY(pg_blocking_pids(blocked.pid))`);
console.log('blocking:', JSON.stringify(locks.rows));
await client.end();
