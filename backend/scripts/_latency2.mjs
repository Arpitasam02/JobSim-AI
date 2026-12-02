import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
let t = Date.now();
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
console.log('connect', Date.now() - t, 'ms');
t = Date.now();
await client.query('BEGIN');
console.log('begin', Date.now() - t, 'ms');
for (const sql of ['SELECT 1', 'SELECT count(*) FROM users', 'SELECT id FROM users LIMIT 1']) {
  t = Date.now();
  await client.query(sql);
  console.log(sql, Date.now() - t, 'ms');
}
t = Date.now();
await client.query('COMMIT');
console.log('commit', Date.now() - t, 'ms');
t = Date.now();
await client.end();
console.log('end', Date.now() - t, 'ms');
