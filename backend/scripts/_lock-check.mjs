import fs from 'node:fs';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

const url = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const client = new pg.Client(postgresConnectionOptions(url));
await client.connect();

// Advisory locks are per session; report who holds or waits on ours.
const locks = await client.query(`
  SELECT l.pid, l.mode, l.granted, a.state, a.backend_start::text AS started,
         left(regexp_replace(a.query, '\\s+', ' ', 'g'), 80) AS q
  FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
  WHERE l.locktype = 'advisory'
  ORDER BY l.pid
`);
console.log('advisory locks:', JSON.stringify(locks.rows, null, 1));

// Cancel only sessions that hold OUR key without granting it a result yet.
for (const row of locks.rows) {
  if (!row.granted) {
    const r = await client.query('SELECT pg_try_advisory_unlock($1) AS unlocked', [0x504c5052]);
    console.log(`pid ${row.pid} waiting; try_unlock on this session:`, r.rows[0]);
  }
}
await client.end();
