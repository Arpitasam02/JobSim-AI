import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const { rows } = await client.query("SELECT now()::text AS db_now, current_setting('TimeZone') AS tz");
console.log('db now :', rows[0].db_now, rows[0].tz);
console.log('node now:', new Date().toISOString());
const skew = await client.query("SELECT extract(epoch FROM now() - $1::timestamptz)::int AS seconds", [new Date().toISOString()]);
console.log('db-minus-node seconds:', skew.rows[0].seconds);
await client.end();
