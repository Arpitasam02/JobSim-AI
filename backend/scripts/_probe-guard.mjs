import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const index = await client.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename IN ('notifications', 'jobs') ORDER BY 1");
console.log(index.rows.map((r) => r.indexname).join('\n'));
const user = (await client.query("SELECT id FROM users WHERE email = 'candidate.1@example.test'")).rows[0];
try {
  await client.query('BEGIN');
  const insert = `INSERT INTO notifications (user_id, notification_type, title, body, payload)
    VALUES ($1, 'verification_probe', 'Probe', 'Probe body', '{}'::jsonb)
    ON CONFLICT (user_id, notification_type, title, body) DO NOTHING`;
  await client.query(insert, [user.id]);
  await client.query(insert, [user.id]);
  const count = await client.query("SELECT count(*)::int n FROM notifications WHERE user_id = $1 AND notification_type = 'verification_probe'", [user.id]);
  console.log('dedupe insert count (expect 1):', count.rows[0].n);
  await client.query('ROLLBACK');
} catch (error) {
  await client.query('ROLLBACK');
  console.log('GUARD FAILED:', error.message);
}
await client.end();
