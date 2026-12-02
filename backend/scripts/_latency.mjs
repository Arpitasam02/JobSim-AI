import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const started = Date.now();
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const connected = Date.now();
for (let index = 0; index < 5; index += 1) {
  const t = Date.now();
  await client.query('SELECT 1');
  console.log(`roundtrip ${index + 1}: ${Date.now() - t}ms`);
}
console.log(`connect: ${connected - started}ms`);
const locks = await client.query("SELECT count(*)::int AS n FROM pg_stat_activity WHERE datname = current_database()");
console.log('sessions:', locks.rows[0].n);
await client.end();
