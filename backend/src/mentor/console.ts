import { Router, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';

/**
 * Mentor console extension — mounted under /api/v1/mentor.
 *
 * Everything here is still scoped by `mentor_assignments`, so a mentor can only
 * read or write rows for a candidate they are actively assigned.
 */
export function createMentorConsoleRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const mentorOnly = requireRoles('mentor');

  function asyncHandler(handler: RequestHandler): RequestHandler {
    return (request, response, next) => {
      Promise.resolve(handler(request, response, next)).catch(next);
    };
  }

  async function menteeIds(mentorId: string): Promise<string[]> {
    const result = await pool.query<{ candidate_id: string }>(
      `SELECT candidate_id FROM mentor_assignments WHERE mentor_id = $1 AND status = 'active'`,
      [mentorId],
    );
    return result.rows.map((row) => row.candidate_id);
  }

  router.get('/mentees/:candidateId/progress', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const mentorId = request.authenticatedUser!.id;
    const ids = await menteeIds(mentorId);
    const candidateId = String(request.params.candidateId);
    if (!ids.includes(candidateId)) {
      return response.status(404).json({ code: 'NOT_FOUND', message: 'Mentee not found.', details: null, requestId: request.requestId });
    }

    const [roadmap, attempts, interviews, streak, applicationRows] = await Promise.all([
      pool.query(
        `SELECT rt.id, rt.title, rt.week_number, rt.completed_at, rt.due_at, rt.assigned_by
         FROM roadmap_tasks rt JOIN skill_gap_plans p ON p.id = rt.plan_id
         WHERE p.candidate_id = $1 ORDER BY rt.week_number, rt.id LIMIT 60`,
        [candidateId],
      ),
      pool.query(
        `SELECT a.title, aa.total_score::float8 AS score, aa.status, aa.submitted_at
         FROM assessment_attempts aa JOIN assessments a ON a.id = aa.assessment_id
         WHERE aa.candidate_id = $1 ORDER BY aa.started_at DESC LIMIT 10`,
        [candidateId],
      ),
      pool.query(
        `SELECT s.interview_type, s.difficulty, s.max_level, s.status, s.started_at,
           (SELECT e.overall_score::float8 FROM interview_evaluations e
            WHERE e.session_id = s.id ORDER BY e.created_at DESC LIMIT 1) AS score
         FROM interview_sessions s WHERE s.candidate_id = $1 ORDER BY s.started_at DESC LIMIT 10`,
        [candidateId],
      ),
      pool.query('SELECT current_streak, longest_streak, last_practice_date FROM practice_streaks WHERE user_id = $1', [candidateId]),
      pool.query(
        `SELECT a.status, a.stage, a.applied_at, j.title, cp.name AS company
         FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_profiles cp ON cp.id = j.company_id
         WHERE a.candidate_id = $1 ORDER BY a.applied_at DESC LIMIT 10`,
        [candidateId],
      ),
    ]);

    const tasks = roadmap.rows;
    const completed = tasks.filter((task) => task.completed_at).length;
    response.json({
      progress: {
        roadmapCompleted: completed,
        roadmapTotal: tasks.length,
        roadmapPercent: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
      },
      tasks,
      attempts: attempts.rows,
      interviews: interviews.rows,
      streak: streak.rows[0] ?? { current_streak: 0, longest_streak: 0, last_practice_date: null },
      applications: applicationRows.rows,
    });
  }));

  router.post('/mentees/:candidateId/feedback', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const parsed = z.object({
      sessionId: z.string().uuid().nullable().optional(),
      rating: z.number().int().min(1).max(5).optional(),
      body: z.string().trim().min(1).max(4000),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      return response.status(400).json({ code: 'VALIDATION_ERROR', message: 'Write feedback up to 4,000 characters.', details: null, requestId: request.requestId });
    }
    const mentorId = request.authenticatedUser!.id;
    const ids = await menteeIds(mentorId);
    const candidateId = String(request.params.candidateId);
    if (!ids.includes(candidateId)) {
      return response.status(404).json({ code: 'NOT_FOUND', message: 'Mentee not found.', details: null, requestId: request.requestId });
    }
    const inserted = await pool.query(
      `INSERT INTO mentor_feedback (mentor_id, candidate_id, session_id, rating, body)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, body, rating, created_at`,
      [mentorId, candidateId, parsed.data.sessionId ?? null, parsed.data.rating ?? null, parsed.data.body],
    );
    await pool.query(
      `INSERT INTO notifications (user_id, notification_type, title, body)
       VALUES ($1, 'mentor_feedback', 'New mentor feedback', $2)`,
      [candidateId, parsed.data.body.slice(0, 200)],
    ).catch(() => { });
    response.status(201).json({ feedback: inserted.rows[0] });
  }));

  router.get('/mentees/:candidateId/feedback', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const ids = await menteeIds(request.authenticatedUser!.id);
    const candidateId = String(request.params.candidateId);
    if (!ids.includes(candidateId)) {
      return response.status(404).json({ code: 'NOT_FOUND', message: 'Mentee not found.', details: null, requestId: request.requestId });
    }
    const result = await pool.query(
      `SELECT id, rating, body, created_at FROM mentor_feedback
       WHERE mentor_id = $1 AND candidate_id = $2 ORDER BY created_at DESC LIMIT 30`,
      [request.authenticatedUser!.id, candidateId],
    );
    response.json({ feedback: result.rows });
  }));

  /** Bulk view of every mentee's headline numbers for the roster table. */
  router.get('/roster', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const mentorId = request.authenticatedUser!.id;
    const result = await pool.query(
      `SELECT u.id, u.name, u.email, ma.focus, ma.status,
         cp.branch, cp.cgpa::float8 AS cgpa, cp.graduation_year,
         api.score AS resume_score,
         api.verdict,
         (SELECT count(*) FROM roadmap_tasks rt JOIN skill_gap_plans p ON p.id = rt.plan_id
          WHERE p.candidate_id = u.id AND rt.completed_at IS NOT NULL)::int AS tasks_done,
         (SELECT count(*) FROM roadmap_tasks rt JOIN skill_gap_plans p ON p.id = rt.plan_id
          WHERE p.candidate_id = u.id)::int AS tasks_total,
         ps.current_streak::int AS streak,
         (SELECT max(aa.total_score::float8) FROM assessment_attempts aa WHERE aa.candidate_id = u.id) AS best_test,
         (SELECT count(*) FROM applications a WHERE a.candidate_id = u.id)::int AS applications,
         (SELECT rr.decision FROM resume_reviews rr WHERE rr.candidate_id = u.id AND rr.mentor_id = ma.mentor_id
          ORDER BY rr.created_at DESC LIMIT 1) AS last_review
       FROM mentor_assignments ma
       JOIN users u ON u.id = ma.candidate_id
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
       LEFT JOIN LATERAL (
         SELECT ra.overall_score::float8 AS score, ra.verdict
         FROM resumes r JOIN resume_versions rv ON rv.resume_id = r.id
         JOIN resume_analyses ra ON ra.resume_version_id = rv.id
         WHERE r.candidate_id = u.id ORDER BY ra.created_at DESC LIMIT 1
       ) api ON true
       LEFT JOIN practice_streaks ps ON ps.user_id = u.id
       WHERE ma.mentor_id = $1 ORDER BY ma.status, u.name`,
      [mentorId],
    );
    response.json({ roster: result.rows });
  }));

  return router;
}
