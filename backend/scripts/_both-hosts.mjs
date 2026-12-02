import fs from 'node:fs';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

const raw = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const targets = {
  pooled: raw,
  direct: raw.replace('-pooler', ''),
};

for (const [label, url] of Object.entries(targets)) {
  const client = new pg.Client({ ...postgresConnectionOptions(url), connectionTimeoutMillis: 20000 });
  try {
    await client.connect();
    const host = (await client.query("SELECT inet_server_addr()::text AS addr, current_database() AS db")).rows[0];
    const c = (await client.query(`SELECT
      (SELECT count(*) FROM users)::int users,
      (SELECT count(*) FROM assessment_attempts)::int attempts,
      (SELECT count(*) FROM resume_analyses)::int analyses,
      (SELECT count(*) FROM platform_settings)::int settings,
      (SELECT count(*) FROM schema_migrations)::int migrations`)).rows[0];
    console.log(label, JSON.stringify(host), JSON.stringify(c));
  } catch (e) {
    console.log(label, 'ERROR', e.message);
  } finally {
    await client.end().catch(() => { });
  }
}
