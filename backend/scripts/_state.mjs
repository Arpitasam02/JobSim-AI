import fs from 'node:fs';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

const url = fs.readFileSync(new URL('../.env', import.meta.url), 'utf8')
  .split(/\r?\n/).find((line) => line.startsWith('DATABASE_URL=')).slice('DATABASE_URL='.length);
const client = new pg.Client(postgresConnectionOptions(url));
await client.connect();

const fks = await client.query(`
  SELECT conname, pg_get_constraintdef(oid) AS def
  FROM pg_constraint WHERE contype = 'f'
    AND conrelid IN ('attempt_answers'::regclass, 'attempt_question_order'::regclass)
`);
console.log('child FKs:', JSON.stringify(fks.rows, null, 1));

const mig = await client.query('SELECT filename, applied_at::text FROM schema_migrations ORDER BY filename');
console.log('migrations:', JSON.stringify(mig.rows.map((r) => `${r.filename} @ ${r.applied_at}`), null, 1));

const tables = ['assessment_attempts', 'attempt_answers', 'attempt_question_order', 'assessment_assignments'];
for (const t of tables) {
  const n = await client.query(`SELECT count(*)::int n FROM ${t}`);
  console.log(`${t}: ${n.rows[0].n}`);
}

// Which candidates currently have any attempt at all, and what the seed expects.
const owners = await client.query(`
  SELECT u.email, count(a.id)::int n FROM users u
  LEFT JOIN assessment_attempts a ON a.candidate_id = u.id
  WHERE u.email LIKE 'candidate.%@example.test' GROUP BY u.email ORDER BY u.email
`);
console.log('attempts per candidate account:', JSON.stringify(owners.rows));

const idx = await client.query(`SELECT indexname FROM pg_indexes WHERE tablename = 'assessment_attempts'`);
console.log('attempt indexes:', JSON.stringify(idx.rows.map((r) => r.indexname)));
await client.end();

// Physical row identity (ctid) changes only when a row is rewritten or deleted
// and re-inserted, so a kept ctid across a re-seed is real idempotency evidence.
const snapshot = await client.query(`
  SELECT 'questions' t, count(*)::int n, md5(string_agg(ctid::text, ',' ORDER BY ctid)) h FROM questions
  UNION ALL SELECT 'jobs', count(*)::int, md5(string_agg(ctid::text, ',' ORDER BY ctid)) FROM jobs
  UNION ALL SELECT 'notifications', count(*)::int, md5(string_agg(ctid::text, ',' ORDER BY ctid)) FROM notifications
  UNION ALL SELECT 'roadmap_tasks', count(*)::int, md5(string_agg(ctid::text, ',' ORDER BY ctid)) FROM roadmap_tasks
  UNION ALL SELECT 'assessment_assignments', count(*)::int, md5(string_agg(ctid::text, ',' ORDER BY ctid)) FROM assessment_assignments
`);
console.log('CTID SNAPSHOT ' + JSON.stringify(snapshot.rows));
