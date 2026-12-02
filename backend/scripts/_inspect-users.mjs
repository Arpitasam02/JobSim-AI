import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();

const seedEmails = await client.query(`
  SELECT email FROM users
  WHERE email ~ '^(candidate|recruiter|placement_officer|mentor|super_admin)\\.[0-9]+@example\\.test$'
`);
console.log('canonical seed users:', seedEmails.rowCount);

const extra = await client.query(`
  SELECT u.email, u.created_at, string_agg(r.slug, ',') AS roles,
         (SELECT count(*) FROM candidate_profiles cp WHERE cp.user_id = u.id) AS profiles
  FROM users u LEFT JOIN user_roles ur ON ur.user_id = u.id LEFT JOIN roles r ON r.id = ur.role_id
  WHERE u.email !~ '^(candidate|recruiter|placement_officer|mentor|super_admin)\\.[0-9]+@example\\.test$'
  GROUP BY u.id ORDER BY u.created_at
`);
for (const row of extra.rows) console.log('extra:', row.email, '|', row.roles, '| profiles', row.profiles, '|', row.created_at?.toISOString?.());

const attempts = await client.query(`
  SELECT u.email, count(*)::int n FROM assessment_attempts a JOIN users u ON u.id = a.candidate_id
  GROUP BY u.email ORDER BY n DESC LIMIT 12
`);
console.log('attempts by candidate:', JSON.stringify(attempts.rows));

const dupes = await client.query(`
  SELECT candidate_id, started_at, count(*)::int n FROM assessment_attempts
  GROUP BY candidate_id, started_at HAVING count(*) > 1
`);
console.log('duplicate attempt keys:', dupes.rowCount);

const inst = await client.query('SELECT id, name, domain FROM institutions ORDER BY created_at');
console.log('institutions:', JSON.stringify(inst.rows));
await client.end();
