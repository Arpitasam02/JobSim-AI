import { Router, type RequestHandler, type Response } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';

/**
 * Mentor API — mounted at /api/v1/mentor.
 *
 * Scope: a mentor can only see a candidate who has an active row in
 * `mentor_assignments` for them. There is no institution-wide or global read
 * path, so an unassigned candidate is unreachable by construction.
 */

const uuidSchema = z.string().uuid();

const reviewSchema = z.object({
  resumeId: z.string().uuid().nullable().optional(),
  decision: z.enum(['approved', 'needs_work', 'flagged']),
  summary: z.string().trim().max(4000).default(''),
  comments: z.array(z.object({
    section: z.string().trim().max(120).default('general'),
    note: z.string().trim().min(1).max(1000),
  })).max(50).default([]),
}).strict();

const taskSchema = z.object({
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).default(''),
  dueAt: z.string().datetime().nullable().optional(),
}).strict();

const evaluationSchema = z.object({
  overallScore: z.number().finite().min(0).max(100).nullable().optional(),
  rubric: z.record(z.number().finite().min(0).max(10)).default({}),
  strengths: z.array(z.string().trim().max(300)).max(20).default([]),
  improvements: z.array(z.string().trim().max(300)).max(20).default([]),
  shortlistRecommendation: z.enum(['likely', 'borderline', 'unlikely']).nullable().optional(),
  notes: z.string().trim().max(4000).default(''),
}).strict();

function sendError(response: Response, status: number, code: string, message: string) {
  response.status(status).json({ code, message, details: null, requestId: response.req.requestId });
}

function asyncHandler(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

/** Candidate ids this mentor is actively assigned. */
async function mentorMentees(pool: Pool, mentorId: string): Promise<string[]> {
  const result = await pool.query<{ candidate_id: string }>(
    `SELECT candidate_id FROM mentor_assignments WHERE mentor_id = $1 AND status = 'active'`,
    [mentorId],
  );
  return result.rows.map((row) => row.candidate_id);
}

export function createMentorRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const mentorOnly = requireRoles('mentor');

  // ---------------------------------------------------------------------
  // Mentees
  // ---------------------------------------------------------------------

  router.get('/mentees', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const result = await pool.query(
      `SELECT ma.id AS assignment_id, ma.focus, ma.status, ma.created_at,
         u.id, u.name, u.email,
         cp.cgpa::float8 AS cgpa, cp.branch, cp.graduation_year,
         i.name AS institution,
         (SELECT a.overall_score FROM resumes r
          JOIN resume_versions rv ON rv.resume_id = r.id
          JOIN resume_analyses a ON a.resume_version_id = rv.id
          WHERE r.candidate_id = u.id ORDER BY a.created_at DESC LIMIT 1)::float8 AS resume_score,
         (SELECT rr.decision FROM resume_reviews rr
          WHERE rr.candidate_id = u.id AND rr.mentor_id = ma.mentor_id
          ORDER BY rr.created_at DESC LIMIT 1) AS last_review
       FROM mentor_assignments ma
       JOIN users u ON u.id = ma.candidate_id
       LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
       LEFT JOIN institutions i ON i.id = cp.institution_id
       WHERE ma.mentor_id = $1
       ORDER BY ma.status, u.name`,
      [request.authenticatedUser!.id],
    );
    response.json({
      mentees: result.rows.map((row) => ({
        ...row,
        resumeScore: row.resume_score === null ? null : Number(row.resume_score),
      })),
    });
  }));

  // ---------------------------------------------------------------------
  // Mentee detail — resume, latest analysis and review history
  // ---------------------------------------------------------------------

  router.get('/mentees/:candidateId', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const candidateId = uuidSchema.safeParse(request.params.candidateId);
    if (!candidateId.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Candidate ID must be a valid UUID.');

    const mentees = await mentorMentees(pool, request.authenticatedUser!.id);
    if (!mentees.includes(candidateId.data)) return sendError(response, 404, 'NOT_FOUND', 'Mentee not found.');

    const [profile, resumes, reviews] = await Promise.all([
      pool.query(
        `SELECT u.id, u.name, u.email, cp.cgpa::float8 AS cgpa, cp.branch, cp.graduation_year,
           cp.target_roles, cp.links, i.name AS institution, b.name AS batch
         FROM users u
         LEFT JOIN candidate_profiles cp ON cp.user_id = u.id
         LEFT JOIN institutions i ON i.id = cp.institution_id
         LEFT JOIN batches b ON b.id = cp.batch_id
         WHERE u.id = $1`,
        [candidateId.data],
      ),
      pool.query(
        `SELECT r.id, r.title, rv.version_number, rv.original_filename,
           a.overall_score::float8 AS overall_score, a.verdict, a.sub_scores, a.created_at,
           (SELECT json_agg(json_build_object(
              'severity', ri.severity, 'issue', ri.issue, 'fix', ri.suggested_fix))
            FROM resume_issues ri WHERE ri.analysis_id = a.id) AS issues
         FROM resumes r
         JOIN resume_versions rv ON rv.resume_id = r.id
         LEFT JOIN LATERAL (
           SELECT * FROM resume_analyses WHERE resume_version_id = rv.id
           ORDER BY created_at DESC LIMIT 1
         ) a ON true
         WHERE r.candidate_id = $1
         ORDER BY rv.created_at DESC`,
        [candidateId.data],
      ),
      pool.query(
        `SELECT id, decision, summary, comments, created_at
         FROM resume_reviews WHERE candidate_id = $1 AND mentor_id = $2
         ORDER BY created_at DESC LIMIT 20`,
        [candidateId.data, request.authenticatedUser!.id],
      ),
    ]);

    if (!profile.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Mentee not found.');
    response.json({
      mentee: profile.rows[0],
      resumes: resumes.rows,
      reviews: reviews.rows,
    });
  }));

  // ---------------------------------------------------------------------
  // Resume review
  // ---------------------------------------------------------------------

  router.post('/mentees/:candidateId/reviews', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const candidateId = uuidSchema.safeParse(request.params.candidateId);
    const parsed = reviewSchema.safeParse(request.body);
    if (!candidateId.success || !parsed.success) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a decision and valid review notes.');
    }

    const mentees = await mentorMentees(pool, request.authenticatedUser!.id);
    if (!mentees.includes(candidateId.data)) return sendError(response, 404, 'NOT_FOUND', 'Mentee not found.');

    if (parsed.data.resumeId) {
      const owned = await pool.query('SELECT id FROM resumes WHERE id = $1 AND candidate_id = $2', [parsed.data.resumeId, candidateId.data]);
      if (!owned.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Resume not found for this mentee.');
    }

    const result = await pool.query(
      `INSERT INTO resume_reviews (mentor_id, candidate_id, resume_id, decision, summary, comments)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)
       RETURNING id, decision, summary, comments, created_at`,
      [request.authenticatedUser!.id, candidateId.data, parsed.data.resumeId ?? null,
      parsed.data.decision, parsed.data.summary, JSON.stringify(parsed.data.comments)],
    );

    // The mentee is told a review is ready; the content stays in the app.
    await pool.query(
      `INSERT INTO notifications (user_id, notification_type, title, body, payload)
       VALUES ($1, 'resume_review', 'Your mentor reviewed your resume', $2, $3::jsonb)
       ON CONFLICT (user_id, notification_type, title, body) DO NOTHING`,
      [candidateId.data, `Review result: ${parsed.data.decision.replace('_', ' ')}.`,
      JSON.stringify({ reviewId: result.rows[0].id, decision: parsed.data.decision })],
    );

    response.status(201).json({ review: result.rows[0] });
  }));

  // ---------------------------------------------------------------------
  // Practice tasks for a mentee
  // ---------------------------------------------------------------------

  router.post('/mentees/:candidateId/tasks', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const candidateId = uuidSchema.safeParse(request.params.candidateId);
    const parsed = taskSchema.safeParse(request.body);
    if (!candidateId.success || !parsed.success) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a task title and valid details.');
    }

    const mentees = await mentorMentees(pool, request.authenticatedUser!.id);
    if (!mentees.includes(candidateId.data)) return sendError(response, 404, 'NOT_FOUND', 'Mentee not found.');

    // A mentor-assigned task needs a skill-gap plan to attach to. Reuse the
    // mentee's newest plan, or create one against their top role.
    const plan = await pool.query(
      `SELECT id FROM skill_gap_plans WHERE candidate_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [candidateId.data],
    );
    let planId = plan.rows[0]?.id;
    if (!planId) {
      const role = await pool.query('SELECT id FROM role_catalog WHERE active = true ORDER BY name LIMIT 1');
      if (!role.rowCount) return sendError(response, 409, 'NO_ROLE_CATALOG', 'No active role exists to build a plan against.');
      const created = await pool.query(
        'INSERT INTO skill_gap_plans (candidate_id, role_id) VALUES ($1, $2) RETURNING id',
        [candidateId.data, role.rows[0].id],
      );
      planId = created.rows[0].id;
    }

    const nextWeek = await pool.query(
      'SELECT COALESCE(max(week_number), 0) + 1 AS week FROM roadmap_tasks WHERE plan_id = $1',
      [planId],
    );

    const result = await pool.query(
      `INSERT INTO roadmap_tasks (plan_id, title, description, week_number, due_at, assigned_by)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, title, description, week_number, due_at, completed_at`,
      [planId, parsed.data.title, parsed.data.description, Number(nextWeek.rows[0].week),
        parsed.data.dueAt ?? null, request.authenticatedUser!.id],
    );

    await pool.query(
      `INSERT INTO notifications (user_id, notification_type, title, body, payload)
       VALUES ($1, 'mentor_task', 'Your mentor assigned a practice task', $2, $3::jsonb)`,
      [candidateId.data, parsed.data.title, JSON.stringify({ taskId: result.rows[0].id })],
    );

    response.status(201).json({ task: result.rows[0] });
  }));

  // ---------------------------------------------------------------------
  // Interview evaluation — human score stored beside the AI score
  // ---------------------------------------------------------------------

  router.get('/interviews', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const mentees = await mentorMentees(pool, request.authenticatedUser!.id);
    if (!mentees.length) return response.json({ interviews: [] });
    const result = await pool.query(
      `SELECT s.id, s.interview_type, s.mode, s.status, s.started_at, s.finished_at,
         u.name AS candidate,
         (SELECT e.overall_score::float8 FROM interview_evaluations e
          WHERE e.session_id = s.id AND e.evaluation_type = 'ai' LIMIT 1) AS ai_score,
         (SELECT e.overall_score::float8 FROM interview_evaluations e
          WHERE e.session_id = s.id AND e.evaluation_type = 'human' LIMIT 1) AS human_score
       FROM interview_sessions s
       JOIN users u ON u.id = s.candidate_id
       WHERE s.candidate_id = ANY($1::uuid[]) AND s.finished_at IS NOT NULL
       ORDER BY s.started_at DESC LIMIT 100`,
      [mentees],
    );
    response.json({ interviews: result.rows });
  }));

  router.post('/interviews/:sessionId/evaluation', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const sessionId = uuidSchema.safeParse(request.params.sessionId);
    const parsed = evaluationSchema.safeParse(request.body);
    if (!sessionId.success || !parsed.success) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid evaluation values.');
    }

    const session = await pool.query(
      'SELECT id, candidate_id FROM interview_sessions WHERE id = $1',
      [sessionId.data],
    );
    if (!session.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Interview session not found.');

    const mentees = await mentorMentees(pool, request.authenticatedUser!.id);
    if (!mentees.includes(session.rows[0].candidate_id)) return sendError(response, 404, 'NOT_FOUND', 'Interview session not found.');

    // One human evaluation per session, per the 006 unique index. Re-evaluating
    // updates the mentor's own record rather than creating a duplicate.
    const result = await pool.query(
      `INSERT INTO interview_evaluations (
        session_id, evaluator_id, evaluation_type, overall_score, rubric,
        strengths, improvements, shortlist_recommendation
       ) VALUES ($1, $2, 'human', $3, $4::jsonb, $5::jsonb, $6::jsonb, $7)
       ON CONFLICT (session_id, evaluation_type) DO UPDATE SET
         evaluator_id = EXCLUDED.evaluator_id,
         overall_score = EXCLUDED.overall_score,
         rubric = EXCLUDED.rubric,
         strengths = EXCLUDED.strengths,
         improvements = EXCLUDED.improvements,
         shortlist_recommendation = EXCLUDED.shortlist_recommendation
       RETURNING id, overall_score::float8 AS overall_score, shortlist_recommendation`,
      [sessionId.data, request.authenticatedUser!.id, parsed.data.overallScore ?? null,
      JSON.stringify({ ...parsed.data.rubric, notes: parsed.data.notes }),
      JSON.stringify(parsed.data.strengths), JSON.stringify(parsed.data.improvements),
      parsed.data.shortlistRecommendation ?? null],
    );
    response.status(201).json({ evaluation: result.rows[0] });
  }));

  // ---------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------

  router.get('/dashboard', authenticate, mentorOnly, asyncHandler(async (request, response) => {
    const mentorId = request.authenticatedUser!.id;
    const [menteeCount, reviews, pending] = await Promise.all([
      pool.query(
        `SELECT count(*)::int AS active FROM mentor_assignments WHERE mentor_id = $1 AND status = 'active'`,
        [mentorId],
      ),
      pool.query('SELECT count(*)::int AS total FROM resume_reviews WHERE mentor_id = $1', [mentorId]),
      pool.query(
        `SELECT count(*)::int AS pending
         FROM mentor_assignments ma
         WHERE ma.mentor_id = $1 AND ma.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM resume_reviews rr
             WHERE rr.candidate_id = ma.candidate_id AND rr.mentor_id = ma.mentor_id
           )`,
        [mentorId],
      ),
    ]);
    response.json({
      totals: {
        activeMentees: Number(menteeCount.rows[0]?.active ?? 0),
        reviewsCompleted: Number(reviews.rows[0]?.total ?? 0),
        pendingReviews: Number(pending.rows[0]?.pending ?? 0),
      },
    });
  }));

  return router;
}
