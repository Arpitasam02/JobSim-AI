import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import pg from "pg";
import { postgresConnectionOptions } from "../src/postgres-connection.mjs";
dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });
const c = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await c.connect();
const scoped = (await c.query("SELECT institution_id FROM placement_institutions LIMIT 1")).rows.map(r=>r.institution_id);
try {
  const r = await c.query(`SELECT count(DISTINCT cp.user_id)::int AS students,
     count(DISTINCT cp.batch_id)::int AS batches,
     count(DISTINCT ra.id) FILTER (WHERE ra.overall_score >= 80)::int AS resume_ready,
     count(DISTINCT cp.user_id) FILTER (WHERE ra.overall_score IS NOT NULL AND ra.overall_score < 60)::int AS at_risk
   FROM candidate_profiles cp
   LEFT JOIN LATERAL (
     SELECT a.id, a.overall_score FROM resumes r
     JOIN resume_versions rv ON rv.resume_id = r.id
     JOIN resume_analyses a ON a.resume_version_id = rv.id
     WHERE r.candidate_id = cp.user_id ORDER BY a.created_at DESC LIMIT 1
   ) ra ON true
   WHERE cp.institution_id = ANY($1::uuid[])`, [scoped]);
  console.log("totals OK", JSON.stringify(r.rows[0]));
} catch (e) { console.log("TOTALS ERR:", e.message.split("\n")[0]); }
try {
  const r = await c.query(`SELECT q.topic, count(*)::int AS answers,
    sum(CASE WHEN aa.is_correct THEN 1 ELSE 0 END)::float8 / NULLIF(count(*),0)::float8 * 100 AS accuracy
   FROM assessment_attempts at JOIN attempt_answers aa ON aa.attempt_id = at.id
   JOIN questions q ON q.id = aa.question_id
   JOIN candidate_profiles cp ON cp.user_id = at.candidate_id
   WHERE cp.institution_id = ANY($1::uuid[]) AND aa.is_correct IS NOT NULL
   GROUP BY q.topic ORDER BY accuracy ASC LIMIT 6`, [scoped]);
  console.log("weakest OK", r.rowCount);
} catch (e) { console.log("WEAKEST ERR:", e.message.split("\n")[0]); }
try {
  const r = await c.query(`SELECT bucket, count(*)::int AS students FROM (
    SELECT CASE WHEN latest IS NULL THEN 'no_resume' WHEN latest >= 80 THEN 'ready' WHEN latest >= 65 THEN 'almost' WHEN latest >= 45 THEN 'needs_work' ELSE 'not_ready' END AS bucket
    FROM (SELECT cp.user_id, (SELECT a.overall_score FROM resumes r JOIN resume_versions rv ON rv.resume_id = r.id JOIN resume_analyses a ON a.resume_version_id = rv.id WHERE r.candidate_id = cp.user_id ORDER BY a.created_at DESC LIMIT 1) AS latest
      FROM candidate_profiles cp WHERE cp.institution_id = ANY($1::uuid[])) per_candidate) b GROUP BY bucket`, [scoped]);
  console.log("readiness OK", JSON.stringify(r.rows));
} catch (e) { console.log("READINESS ERR:", e.message.split("\n")[0]); }
try {
  const r = await c.query(`SELECT COALESCE(dept,'Unassigned') AS department, count(*)::int AS students, round(avg(score),1) AS average_score
   FROM (SELECT COALESCE(cp.branch,'Unassigned') AS dept, (SELECT a.overall_score FROM resumes r JOIN resume_versions rv ON rv.resume_id = r.id JOIN resume_analyses a ON a.resume_version_id = rv.id WHERE r.candidate_id = cp.user_id ORDER BY a.created_at DESC LIMIT 1)::float8 AS score
     FROM candidate_profiles cp WHERE cp.institution_id = ANY($1::uuid[])) per_candidate GROUP BY dept ORDER BY students DESC`, [scoped]);
  console.log("departments OK", r.rowCount);
} catch (e) { console.log("DEPTS ERR:", e.message.split("\n")[0]); }
await c.end();
