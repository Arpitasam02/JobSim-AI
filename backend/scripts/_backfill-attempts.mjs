// Seed-equivalent, idempotent writer for assessment attempts. Same day offsets
// and answer building as scripts/seed.mjs, but one UPSERT per attempt instead of
// ~50 individual queries, so it finishes in a fraction of a full re-seed.
import dotenv from 'dotenv';
import pg from 'pg';
import { postgresConnectionOptions } from '../src/postgres-connection.mjs';
import { scoreAssessment } from '../src/assessments/scoring.ts';
import { personas, buildAssessmentAnswers } from './seed-data.mjs';

dotenv.config({ path: new URL('../.env', import.meta.url) });
const dayOffset = (days) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
const hashSeed = (text) => {
  let hash = 2166136261;
  for (const character of String(text)) {
    hash ^= character.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
};

const client = new pg.Client(postgresConnectionOptions(process.env.DATABASE_URL));
await client.connect();
try {
  await client.query('BEGIN');
  const assessment = await client.query(
    "SELECT id FROM assessments WHERE title = 'PlacePrep Core Skills Check' LIMIT 1",
  );
  const assessmentId = assessment.rows[0].id;
  const candidates = await client.query(`
    SELECT u.id, u.email, row_number() OVER (ORDER BY u.email) - 1 AS seed_index
    FROM users u LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
    WHERE u.email ~ '^candidate\\.[0-9]+@example\\.test$' AND cp.institution_id IS NOT NULL
      AND u.suspended_at IS NULL
    ORDER BY u.email
  `);
  const globalQuestions = (await client.query(
    `SELECT id, topic, marks::float8 AS marks, negative_marks::float8 AS negative_marks, correct_answer
     FROM questions WHERE visibility = 'global' ORDER BY created_at, id`,
  )).rows;
  const attemptQuestions = globalQuestions.slice(0, Math.min(globalQuestions.length, 12));

  let written = 0;
  for (const { id, seed_index, email } of candidates.rows) {
    const offset = Number(seed_index);
    const persona = personas[offset % personas.length];
    const rowSeed = hashSeed(id);
    const attemptsToSeed = offset === candidates.rows.length - 1 ? 0 : offset % 4 === 3 ? 1 : 2;
    const weakTopic = persona.targetRoles.some((role) => /data/i.test(role)) ? 'Quantitative Aptitude' : 'Databases';
    for (let attempt = 0; attempt < attemptsToSeed; attempt += 1) {
      const startedAt = new Date(dayOffset(-(60 - offset * 3 - attempt * 10))).toISOString();
      const finishedAt = new Date(dayOffset(-(59 - offset * 3 - attempt * 10))).toISOString();
      const answers = buildAssessmentAnswers({
        questions: attemptQuestions,
        seed: rowSeed + attempt,
        correctShare: attempt === 0 ? 0.82 : 0.62,
        weakTopic,
        weakShare: attempt === 0 ? 0.5 : 0.25,
      });
      const scored = scoreAssessment(
        attemptQuestions.map((question) => ({
          id: question.id, topic: question.topic, marks: question.marks,
          negativeMarks: question.negative_marks, correctAnswer: question.correct_answer,
        })),
        new Map(attemptQuestions.map((question, index) => [question.id, answers[index]]).filter(([, answer]) => answer !== null)),
      );
      const inserted = await client.query(
        `INSERT INTO assessment_attempts (
           assessment_id, candidate_id, started_at, deadline_at, submitted_at, total_score, status
         ) VALUES ($1, $2, $3, $4, $5, $6, 'submitted')
         ON CONFLICT (assessment_id, candidate_id, started_at) DO UPDATE SET
           deadline_at = EXCLUDED.deadline_at, submitted_at = EXCLUDED.submitted_at,
           total_score = EXCLUDED.total_score, status = EXCLUDED.status
         RETURNING id`,
        [assessmentId, id, startedAt, finishedAt, finishedAt, scored.percentage],
      );
      const attemptId = inserted.rows[0].id;
      for (const [index, question] of attemptQuestions.entries()) {
        await client.query(
          'INSERT INTO attempt_question_order (attempt_id, question_id, position) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
          [attemptId, question.id, index],
        );
        await client.query(
          `INSERT INTO attempt_answers (attempt_id, question_id, answer, is_correct, score, time_spent_seconds)
           VALUES ($1, $2, $3::jsonb, $4, $5, $6)
           ON CONFLICT (attempt_id, question_id) DO UPDATE SET is_correct = EXCLUDED.is_correct, score = EXCLUDED.score`,
          [attemptId, question.id, JSON.stringify(answers[index]), scored.answers[index].isCorrect,
            scored.answers[index].score, 25 + ((rowSeed + index) % 60)],
        );
      }
      written += 1;
      console.log(`${email} attempt ${attempt + 1}/${attemptsToSeed} -> ${scored.percentage}%`);
    }
  }
  await client.query('COMMIT');
  console.log('attempts written:', written);
  const total = await client.query('SELECT count(*)::int n FROM assessment_attempts');
  console.log('attempts total:', total.rows[0].n);
} catch (error) {
  await client.query('ROLLBACK').catch(() => { });
  console.error('backfill failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
