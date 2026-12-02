import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
const user = await client.query(
  `SELECT u.id, u.created_at::text, u.email_verified_at::text, cp.institution_id IS NOT NULL AS has_profile
   FROM users u LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
   WHERE u.email = 'swetasamanl00192@gmail.com'`,
);
console.log('user:', JSON.stringify(user.rows));
const attempts = await client.query(
  `SELECT a.id, a.started_at::text, a.submitted_at::text, a.total_score::text, ass.title
   FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id JOIN assessments ass ON ass.id = a.assessment_id
   WHERE u.email = 'swetasamanl00192@gmail.com'`,
);
console.log('attempts:', JSON.stringify(attempts.rows));
const seeded = await client.query(
  "SELECT count(*)::int n FROM users WHERE email NOT LIKE '%@example.test'",
);
console.log('non-seed users:', seeded.rows[0].n);

// Which seeded candidate is missing an attempt (the seed expects 4 each)?
const per = await client.query(`
  SELECT u.email, count(a.id)::int n FROM users u
  LEFT JOIN assessment_attempts a ON a.candidate_id = u.id
  WHERE u.email LIKE 'candidate.%@example.test'
  GROUP BY u.email ORDER BY u.email
`);
console.log(JSON.stringify(per.rows));
await client.end();
