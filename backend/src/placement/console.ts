
import { Router, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';

/**
 * Extension endpoints used by the rebuilt placement-cell console.
 *
 * Kept in a separate module so `routes.ts` stays focused on the original,
 * tested flows; `app.ts` mounts both routers under /api/v1/placement.
 */
export function createPlacementConsoleRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const placementOnly = requireRoles('placement_team');

  async function placementScope(userId: string): Promise<string[]> {
    const result = await pool.query<{ institution_id: string }>(
      'SELECT institution_id FROM placement_institutions WHERE user_id = $1',
      [userId],
    );
    return result.rows.map((row) => row.institution_id);
  }

  function asyncHandler(handler: RequestHandler): RequestHandler {
    return (request, response, next) => {
      Promise.resolve(handler(request, response, next)).catch(next);
    };
  }

  /** Open jobs the cell can turn into a drive, grouped by industry. */
  router.get('/available-jobs', authenticate, placementOnly, asyncHandler(async (_request, response) => {
    const jobs = await pool.query(
      `SELECT j.id, j.title, j.location, j.experience_level, j.industry, j.work_mode,
        j.package_min::float8 AS package_min, j.package_max::float8 AS package_max,
        j.minimum_cgpa::float8 AS minimum_cgpa, j.eligible_branches, j.deadline,
        cp.name AS company, rc.name AS role_name
       FROM jobs j JOIN company_profiles cp ON cp.id = j.company_id
       LEFT JOIN role_catalog rc ON rc.id = j.role_id
       WHERE j.status = 'open' AND (j.deadline IS NULL OR j.deadline >= now())
       ORDER BY j.created_at DESC LIMIT 200`,
    );
    const industries = await pool.query(
      `SELECT DISTINCT COALESCE(industry, 'Other') AS industry FROM jobs WHERE status = 'open' ORDER BY 1`,
    );
    response.json({ jobs: jobs.rows, industries: industries.rows.map((row) => row.industry) });
  }));

  /** Per-student drill-down: profile, latest analysis, attempts, interviews, applications. */
  router.get('/students/:candidateId', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const scoped = await placementScope(request.authenticatedUser!.id);
    const student = await pool.query(
      `SELECT u.id, u.name, u.email, cp.branch, cp.cgpa::float8 AS cgpa, cp.graduation_year,
        cp.location, cp.target_roles, cp.recruiter_visibility, b.name AS batch, i.name AS institution
       FROM users u JOIN candidate_profiles cp ON cp.user_id = u.id
       LEFT JOIN batches b ON b.id = cp.batch_id
       LEFT JOIN institutions i ON i.id = cp.institution_id
       WHERE u.id = $1 AND cp.institution_id = ANY($2::uuid[])`,
      [request.params.candidateId, scoped],
    );
    if (!student.rowCount) return response.status(404).json({ code: 'NOT_FOUND', message: 'Student not found in your institution.', details: null, requestId: request.requestId });

    const [analyses, attempts, interviews, applications] = await Promise.all([
      pool.query(
        `SELECT ra.overall_score::float8 AS score, ra.verdict, ra.created_at
         FROM resumes r JOIN resume_versions rv ON rv.resume_id = r.id
         JOIN resume_analyses ra ON ra.resume_version_id = rv.id
         WHERE r.candidate_id = $1 ORDER BY ra.created_at DESC LIMIT 6`,
        [request.params.candidateId],
      ),
      pool.query(
        `SELECT a.title, aa.total_score::float8 AS score, aa.status, aa.submitted_at
         FROM assessment_attempts aa JOIN assessments a ON a.id = aa.assessment_id
         WHERE aa.candidate_id = $1 ORDER BY aa.started_at DESC LIMIT 6`,
        [request.params.candidateId],
      ),
      pool.query(
        `SELECT s.interview_type, s.status, s.started_at,
           (SELECT e.overall_score::float8 FROM interview_evaluations e WHERE e.session_id = s.id ORDER BY e.created_at DESC LIMIT 1) AS score
         FROM interview_sessions s WHERE s.candidate_id = $1 ORDER BY s.started_at DESC LIMIT 6`,
        [request.params.candidateId],
      ),
      pool.query(
        `SELECT a.status, a.stage, a.applied_at, j.title, cp.name AS company
         FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_profiles cp ON cp.id = j.company_id
         WHERE a.candidate_id = $1 ORDER BY a.applied_at DESC LIMIT 10`,
        [request.params.candidateId],
      ),
    ]);
    response.json({
      student: student.rows[0],
      analyses: analyses.rows,
      attempts: attempts.rows,
      interviews: interviews.rows,
      applications: applications.rows,
    });
  }));

  return router;
}
