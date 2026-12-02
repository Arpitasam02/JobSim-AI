// One-off repair for assessment attempts written by earlier seed versions.
// They passed `started_at` as a JS Date, so pg kept millisecond precision and
// every seed run inserted fresh attempts (with their answers) instead of
// reusing the previous row, inflating placement readiness metrics.
//
// Canonical rows are rebuilt by timestamp: the DB stores UTC and the seed's
// day buckets are whole days at 00:00Z, so rows are ranked per
// (candidate, day bucket). The newest survives; its timestamps are moved onto
// the seed's current day bucket. Only assessed candidates from the demo
// institution that are not suspended are touched. Safe to re-run.
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const dayOffset = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
try {
  await client.query('BEGIN');
  const candidates = await client.query(`
    SELECT u.id, row_number() OVER (ORDER BY u.email) - 1 AS seed_index
    FROM users u LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
    WHERE u.email ~ '^candidate\\.[0-9]+@example\\.test$' AND cp.institution_id IS NOT NULL
      AND u.suspended_at IS NULL
    ORDER BY u.email
  `);
  const expectedFor = (offset) => (offset % 4 === 3 ? 1 : 2);

  const deleted = await client.query(`
    DELETE FROM assessment_attempts a
    USING (
      SELECT id, row_number() OVER (
        PARTITION BY candidate_id, date_trunc('day', started_at - interval '6 hours')
        ORDER BY started_at DESC, id DESC
      ) AS rank
      FROM assessment_attempts
      WHERE candidate_id = ANY($1::uuid[])
    ) dupe
    WHERE a.id = dupe.id AND dupe.rank > 1
  `, [candidates.rows.map((row) => row.id)]);
  console.log('removed duplicate attempts:', deleted.rowCount);

  let retimed = 0;
  let expected = 0;
  for (const { id, seed_index } of candidates.rows) {
    const offset = Number(seed_index);
    for (let attempt = 0; attempt < expectedFor(offset); attempt += 1) {
      expected += 1;
      const result = await client.query(
        `UPDATE assessment_attempts SET started_at = $2, deadline_at = $3, submitted_at = $3
         WHERE id = (
           SELECT id FROM assessment_attempts
           WHERE candidate_id = $1 ORDER BY started_at LIMIT 1 OFFSET $4
         )`,
        [id, new Date(dayOffset(-(60 - offset * 3 - attempt * 10))).toISOString(),
          new Date(dayOffset(-(59 - offset * 3 - attempt * 10))).toISOString(), attempt],
      );
      retimed += result.rowCount;
    }
  }
  console.log('attempts retimed:', retimed, 'expected:', expected);
  if (retimed !== expected) throw new Error(`expected ${expected} attempts, retimed ${retimed}`);
  await client.query('COMMIT');
  const remaining = await client.query('SELECT count(*)::int n FROM assessment_attempts');
  console.log('attempts remaining:', remaining.rows[0].n);
} catch (error) {
  await client.query('ROLLBACK').catch(() => { });
  console.error('repair failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
