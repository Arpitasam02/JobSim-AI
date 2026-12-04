import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
try {
  await client.query('BEGIN');
  const inst = await client.query('SELECT id FROM institutions ORDER BY created_at LIMIT 1');
  console.log('institution rows:', inst.rowCount);
  if (inst.rowCount) {
    const institutionId = inst.rows[0].id;
    const placement = await client.query("SELECT id FROM users WHERE email = 'placement_team.1@example.test'");
    console.log('placement rows:', placement.rowCount);
    if (placement.rowCount) {
      await client.query('INSERT INTO placement_institutions (user_id, institution_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [placement.rows[0].id, institutionId]);
      console.log('inserted placement_institutions OK');
    }
    const cands = await client.query("SELECT id FROM users WHERE email LIKE 'candidate.%' ORDER BY email LIMIT 4");
    const mentors = await client.query("SELECT id FROM users WHERE email LIKE 'mentor.%' ORDER BY email LIMIT 2");
    console.log('candidates:', cands.rowCount, 'mentors:', mentors.rowCount);
    for (const mentor of mentors.rows) {
      for (const cand of cands.rows) {
        await client.query(
          `INSERT INTO mentor_assignments (mentor_id, candidate_id, assigned_by, focus)
           VALUES ($1,$2,$3,'Resume and interview readiness') ON CONFLICT DO NOTHING`,
          [mentor.id, cand.id, placement.rows[0]?.id ?? null],
        );
      }
    }
    console.log('mentor assignments OK');
    await client.query(
      `INSERT INTO platform_settings (key, value, description)
       VALUES ('scoring_weights', $1::jsonb, 'x') ON CONFLICT (key) DO NOTHING`,
      [JSON.stringify({ resume: 25, roleFit: 20, assessments: 25, interviews: 20, profile: 10 })],
    );
    console.log('platform_settings OK');
    const job = await client.query('SELECT id FROM jobs ORDER BY created_at LIMIT 1');
    console.log('jobs:', job.rowCount);
    if (job.rowCount) {
      await client.query(
        `INSERT INTO placement_drives (institution_id, job_id, created_by, title, status, minimum_cgpa)
         VALUES ($1,$2,$3,'Campus drive','open',6.5) ON CONFLICT (institution_id, job_id) DO NOTHING`,
        [institutionId, job.rows[0].id, placement.rows[0]?.id ?? null],
      );
      console.log('placement_drives OK');
    }
  }
  await client.query('COMMIT');
  console.log('COMMITTED');
} catch (error) {
  await client.query('ROLLBACK').catch(() => { });
  console.log('ERROR:', error.message.split('\n')[0]);
  console.log('CODE:', error.code);
  console.log('DETAIL:', error.detail ?? '');
  console.log('CONSTRAINT:', error.constraint ?? '');
}
await client.end();
