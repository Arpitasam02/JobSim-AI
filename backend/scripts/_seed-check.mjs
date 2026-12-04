import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const checks = [
  ['placement_institutions', 'SELECT count(*)::int AS n FROM placement_institutions'],
  ['mentor_assignments', 'SELECT count(*)::int AS n FROM mentor_assignments'],
  ['placement_drives', 'SELECT count(*)::int AS n FROM placement_drives'],
  ['platform_settings', "SELECT count(*)::int AS n FROM platform_settings WHERE key = 'scoring_weights'"],
  ['candidate_profiles with institution', 'SELECT count(*)::int AS n FROM candidate_profiles WHERE institution_id IS NOT NULL'],
];
for (const [label, sql] of checks) {
  const result = await client.query(sql);
  console.log(`${label}: ${result.rows[0].n}`);
}
await client.end();
