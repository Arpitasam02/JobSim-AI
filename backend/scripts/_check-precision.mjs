import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();

// started_at values show whether the seed stored sub-millisecond digits
// (defaultPostgresTypeParsers would keep µs). Rounded-to-ms values end in 000.
const r = await client.query(`
  SELECT started_at::text AS raw, count(*)::int n
  FROM assessment_attempts GROUP BY 1 ORDER BY 1 DESC LIMIT 4
`);
console.log('attempt started_at samples:', JSON.stringify(r.rows));
const ms = await client.query(`
  SELECT count(*)::int total,
         count(*) FILTER (WHERE date_trunc('milliseconds', started_at) = started_at)::int ms_aligned
  FROM assessment_attempts
`);
console.log('attempts total / millisecond-aligned:', JSON.stringify(ms.rows[0]));
await client.end();
