import dotenv from 'dotenv';
import path from 'node:path';
import pg from 'pg';

dotenv.config({ path: path.join(process.cwd(), 'backend', '.env') });

const url = process.env.DATABASE_URL;
if (!url) {
  console.log('NO DATABASE_URL');
  process.exit(1);
}
const safe = url.replace(/:\/\/([^:]+):[^@]+@/, '://$1:***@');

async function attempt(label, timeoutMs) {
  const client = new pg.Client({
    connectionString: url,
    connectionTimeoutMillis: timeoutMs,
    ssl: { rejectUnauthorized: false },
  });
  const started = Date.now();
  try {
    await client.connect();
    const r = await client.query('SELECT 1 AS ok');
    console.log(`${label}: OK rows=${JSON.stringify(r.rows)} in ${Date.now() - started}ms`);
  } catch (e) {
    console.log(`${label}: FAIL in ${Date.now() - started}ms`);
    console.log(`  code=${e.code} message=${String(e.message).split('\n')[0]}`);
  } finally {
    try { await client.end(); } catch { }
  }
}

console.log('target:', safe);
await attempt('timeout=5000', 5000);
await attempt('timeout=30000', 30000);
