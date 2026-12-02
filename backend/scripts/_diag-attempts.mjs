import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();

const cols = await client.query(`
  SELECT column_name, data_type FROM information_schema.columns
  WHERE table_name = 'assessment_attempts' ORDER BY ordinal_position
`);
console.log('assessment_attempts columns:', JSON.stringify(cols.rows));

const cons = await client.query(`
  SELECT conname, pg_get_constraintdef(oid) def FROM pg_constraint
  WHERE conrelid = 'assessment_attempts'::regclass
`);
console.log('constraints:', JSON.stringify(cons.rows, null, 1));

const idx = await client.query(`
  SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'assessment_attempts'
`);
console.log('indexes:', JSON.stringify(idx.rows, null, 1));

const assess = await client.query(`
  SELECT a.id, a.title, a.creator_id, (SELECT count(*)::int FROM assessment_attempts x WHERE x.assessment_id = a.id) attempts
  FROM assessments a ORDER BY a.created_at
`);
console.log('assessments:', JSON.stringify(assess.rows, null, 1));

const grouped = await client.query(`
  SELECT assessment_id, candidate_id, started_at::text, count(*)::int n
  FROM assessment_attempts GROUP BY 1,2,3 HAVING count(*) > 1 ORDER BY n DESC LIMIT 5
`);
console.log('duplicate (assessment,candidate,started_at):', JSON.stringify(grouped.rows));

const answers = await client.query(`
  SELECT attempt_id, count(*)::int n FROM attempt_answers GROUP BY 1 ORDER BY n DESC LIMIT 3
`);
console.log('answers per attempt (top):', JSON.stringify(answers.rows));
await client.end();
