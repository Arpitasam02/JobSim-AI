import fs from 'node:fs';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

const url = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const client = new pg.Client(postgresConnectionOptions(url));
await client.connect();

// Free the workspace advisory lock held by a dead client (a killed harness left
// its server session alive). Only advisory-lock holders are touched.
const holders = await client.query(`
  SELECT a.pid, a.state, a.backend_start::text AS started
  FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
  WHERE l.locktype = 'advisory' AND l.granted AND a.pid != pg_backend_pid()
`);
console.log('lock holders:', JSON.stringify(holders.rows));
for (const row of holders.rows) {
  const r = await client.query('SELECT pg_terminate_backend($1) AS killed', [row.pid]);
  console.log(`terminated pid ${row.pid}:`, r.rows[0].killed);
}
await client.end();
