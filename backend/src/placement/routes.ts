import { Router, type RequestHandler, type Response } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';

/**
 * Placement Team (Training & Placement) API — mounted at /api/v1/placement.
 *
 * Scope: a placement team member only ever sees candidates linked to an
 * institution they administer (`placement_institutions`). Every query joins
 * through that table so
 * a cross-institution read cannot be expressed, rather than filtering results
 * after the fact.
 */

const uuidSchema = z.string().uuid();

const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
}).strict();

const importSchema = z.object({
  batchId: z.string().uuid(),
  students: z.array(z.object({
    email: z.string().trim().email().max(254),
    name: z.string().trim().min(1).max(120),
    cgpa: z.number().finite().min(0).max(10).nullable().optional(),
    branch: z.string().trim().max(120).nullable().optional(),
    graduationYear: z.number().int().min(2000).max(2100).nullable().optional(),
  })).min(1).max(500),
}).strict();

const batchSchema = z.object({
  institutionId: z.string().uuid(),
  name: z.string().trim().min(1).max(120),
  graduationYear: z.number().int().min(2000).max(2100).nullable().optional(),
  department: z.string().trim().max(120).nullable().optional(),
}).strict();

const driveSchema = z.object({
  institutionId: z.string().uuid(),
  jobId: z.string().uuid(),
  title: z.string().trim().min(1).max(160),
  minimumCgpa: z.number().finite().min(0).max(10).nullable().optional(),
  eligibleBranches: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  graduationYears: z.array(z.number().int().min(2000).max(2100)).max(30).default([]),
  opensAt: z.string().datetime().nullable().optional(),
  closesAt: z.string().datetime().nullable().optional(),
  status: z.enum(['draft', 'open', 'closed']).default('draft'),
}).strict();

const drivePatchSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  minimumCgpa: z.number().finite().min(0).max(10).nullable().optional(),
  eligibleBranches: z.array(z.string().trim().min(1).max(100)).max(30).optional(),
  graduationYears: z.array(z.number().int().min(2000).max(2100)).max(30).optional(),
  opensAt: z.string().datetime().nullable().optional(),
  closesAt: z.string().datetime().nullable().optional(),
  status: z.enum(['draft', 'open', 'closed']).optional(),
}).strict();

const assignmentSchema = z.object({
  assessmentId: z.string().uuid(),
  candidateIds: z.array(z.string().uuid()).min(1).max(500),
  dueAt: z.string().datetime().nullable().optional(),
}).strict();

const outcomeSchema = z.object({
  candidateId: z.string().uuid(),
  jobId: z.string().uuid().nullable().optional(),
  outcome: z.enum(['applied', 'oa_cleared', 'interview_cleared', 'offer', 'rejected']),
}).strict();

function sendError(response: Response, status: number, code: string, message: string) {
  response.status(status).json({ code, message, details: null, requestId: response.req.requestId });
}

function asyncHandler(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

/**
 * Institution ids the placement may act on. `institutionId` narrows the scope to
 * one institution after confirming the placement administers it.
 */
async function placementScope(pool: Pool, userId: string, institutionId?: string): Promise<string[]> {
  const result = await pool.query<{ institution_id: string }>(
    `SELECT institution_id FROM placement_institutions WHERE user_id = $1`,
    [userId],
  );
  const ids = result.rows.map((row) => row.institution_id);
  if (institutionId) return ids.filter((id) => id === institutionId);
  return ids;
}

export function createPlacementRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const placementOnly = requireRoles('placement_team');

  // ---------------------------------------------------------------------
  // Scope
  // ---------------------------------------------------------------------

  router.get('/institutions', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const result = await pool.query(
      `SELECT i.id, i.name, i.domain, count(DISTINCT b.id)::int AS batches
       FROM placement_institutions io
       JOIN institutions i ON i.id = io.institution_id
       LEFT JOIN batches b ON b.institution_id = i.id
       WHERE io.user_id = $1
       GROUP BY i.id
       ORDER BY i.name`,
      [request.authenticatedUser!.id],
    );
    response.json({ institutions: result.rows });
  }));

  // ---------------------------------------------------------------------
  // Dashboard — batch readiness funnel and at-risk students
  // ---------------------------------------------------------------------

  router.get('/dashboard', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) {
      return response.json({
        institutions: [], totals: { students: 0, batches: 0, resumeReady: 0, atRisk: 0 },
        readiness: [], weakestTopics: [], departments: [],
      });
    }

    const [totals, readiness, weakest, departments] = await Promise.all([
      pool.query(
        `SELECT
           count(DISTINCT cp.user_id)::int AS students,
           count(DISTINCT cp.batch_id)::int AS batches,
           count(DISTINCT ra.id) FILTER (WHERE ra.overall_score >= 80)::int AS resume_ready,
           -- At risk means a scored resume that is below the improvement
           -- threshold. A student with no resume at all is not "at risk"; they
           -- have not started, and the readiness funnel reports that separately.
           count(DISTINCT cp.user_id) FILTER (
             WHERE ra.overall_score IS NOT NULL AND ra.overall_score < 60
           )::int AS at_risk
         FROM candidate_profiles cp
         LEFT JOIN LATERAL (
           SELECT a.id, a.overall_score
           FROM resumes r
           JOIN resume_versions rv ON rv.resume_id = r.id
           JOIN resume_analyses a ON a.resume_version_id = rv.id
           WHERE r.candidate_id = cp.user_id
           ORDER BY a.created_at DESC LIMIT 1
         ) ra ON true
         WHERE cp.institution_id = ANY($1::uuid[])`,
        [scoped],
      ),
      pool.query(
        `SELECT bucket, count(*)::int AS students FROM (
           SELECT CASE
             WHEN latest IS NULL THEN 'no_resume'
             WHEN latest >= 80 THEN 'ready'
             WHEN latest >= 65 THEN 'almost'
             WHEN latest >= 45 THEN 'needs_work'
             ELSE 'not_ready'
           END AS bucket
           FROM (
             SELECT cp.user_id, (
               SELECT a.overall_score
               FROM resumes r
               JOIN resume_versions rv ON rv.resume_id = r.id
               JOIN resume_analyses a ON a.resume_version_id = rv.id
               WHERE r.candidate_id = cp.user_id
               ORDER BY a.created_at DESC LIMIT 1
             ) AS latest
             FROM candidate_profiles cp
             WHERE cp.institution_id = ANY($1::uuid[])
           ) per_candidate
         ) b GROUP BY bucket`,
        [scoped],
      ),
      pool.query(
        `SELECT q.topic, count(*)::int AS answers,
           sum(CASE WHEN aa.is_correct THEN 1 ELSE 0 END)::float8
             / NULLIF(count(*), 0)::float8 * 100 AS accuracy
         FROM assessment_attempts at
         JOIN attempt_answers aa ON aa.attempt_id = at.id
         JOIN questions q ON q.id = aa.question_id
         JOIN candidate_profiles cp ON cp.user_id = at.candidate_id
         WHERE cp.institution_id = ANY($1::uuid[]) AND aa.is_correct IS NOT NULL
         GROUP BY q.topic
         HAVING count(*) >= 1
         ORDER BY accuracy ASC, answers DESC
         LIMIT 6`,
        [scoped],
      ),
      pool.query(
        `SELECT COALESCE(dept, 'Unassigned') AS department,
           count(*)::int AS students,
           round(avg(score)::numeric, 1) AS average_score
         FROM (
           SELECT COALESCE(cp.branch, 'Unassigned') AS dept,
             (SELECT a.overall_score FROM resumes r
              JOIN resume_versions rv ON rv.resume_id = r.id
              JOIN resume_analyses a ON a.resume_version_id = rv.id
              WHERE r.candidate_id = cp.user_id
              ORDER BY a.created_at DESC LIMIT 1)::float8 AS score
           FROM candidate_profiles cp
           WHERE cp.institution_id = ANY($1::uuid[])
         ) per_candidate
         GROUP BY dept
         ORDER BY students DESC`,
        [scoped],
      ),
    ]);

    const row = totals.rows[0] ?? {};
    response.json({
      institutions: scoped,
      totals: {
        students: Number(row.students ?? 0),
        batches: Number(row.batches ?? 0),
        resumeReady: Number(row.resume_ready ?? 0),
        atRisk: Number(row.at_risk ?? 0),
      },
      readiness: readiness.rows.map((entry) => ({ bucket: entry.bucket, students: Number(entry.students) })),
      weakestTopics: weakest.rows.map((entry) => ({
        topic: entry.topic, answers: Number(entry.answers), accuracy: Number(entry.accuracy ?? 0),
      })),
      departments: departments.rows.map((entry) => ({
        department: entry.department, students: Number(entry.students), averageScore: entry.average_score === null ? null : Number(entry.average_score),
      })),
    });
  }));

  // ---------------------------------------------------------------------
  // Batches
  // ---------------------------------------------------------------------

  router.get('/batches', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) return response.json({ batches: [] });
    const result = await pool.query(
      `SELECT b.id, b.name, b.graduation_year, b.department, i.name AS institution,
         count(cp.user_id)::int AS students
       FROM batches b
       JOIN institutions i ON i.id = b.institution_id
       LEFT JOIN candidate_profiles cp ON cp.batch_id = b.id
       WHERE b.institution_id = ANY($1::uuid[])
       GROUP BY b.id, i.name
       ORDER BY b.created_at DESC`,
      [scoped],
    );
    response.json({ batches: result.rows });
  }));

  router.post('/batches', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const parsed = batchSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid batch details.');
    const scoped = await placementScope(pool, request.authenticatedUser!.id, parsed.data.institutionId);
    if (!scoped.length) return sendError(response, 404, 'NOT_FOUND', 'Institution not found.');

    const existing = await pool.query(
      'SELECT id FROM batches WHERE institution_id = $1 AND name = $2',
      [parsed.data.institutionId, parsed.data.name],
    );
    if (existing.rowCount) return sendError(response, 409, 'BATCH_EXISTS', 'A batch with this name already exists.');

    const result = await pool.query(
      `INSERT INTO batches (institution_id, name, graduation_year, department)
       VALUES ($1, $2, $3, $4) RETURNING id, name, graduation_year, department`,
      [parsed.data.institutionId, parsed.data.name, parsed.data.graduationYear ?? null, parsed.data.department ?? null],
    );
    response.status(201).json({ batch: { ...result.rows[0], students: 0 } });
  }));

  // ---------------------------------------------------------------------
  // Student roster + CSV-style bulk import
  // ---------------------------------------------------------------------

  router.get('/students', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const query = pageQuerySchema.safeParse(request.query);
    if (!query.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Page values must be positive integers.');
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) return response.json({ students: [], pagination: { page: 1, pageSize: 25, total: 0 } });
    const { page, pageSize } = query.data;

    const [count, rows] = await Promise.all([
      pool.query(
        `SELECT count(*)::float8 AS total FROM candidate_profiles cp WHERE cp.institution_id = ANY($1::uuid[])`,
        [scoped],
      ),
      pool.query(
        `SELECT u.id, u.name, u.email, cp.cgpa::float8 AS cgpa, cp.branch, cp.graduation_year,
           cp.recruiter_visibility, b.name AS batch,
           (SELECT a.overall_score FROM resumes r
            JOIN resume_versions rv ON rv.resume_id = r.id
            JOIN resume_analyses a ON a.resume_version_id = rv.id
            WHERE r.candidate_id = u.id ORDER BY a.created_at DESC LIMIT 1)::float8 AS resume_score
         FROM candidate_profiles cp
         JOIN users u ON u.id = cp.user_id
         LEFT JOIN batches b ON b.id = cp.batch_id
         WHERE cp.institution_id = ANY($1::uuid[])
         ORDER BY u.name
         LIMIT $2 OFFSET $3`,
        [scoped, pageSize, (page - 1) * pageSize],
      ),
    ]);
    response.json({
      students: rows.rows.map((row) => ({
        ...row, resumeScore: row.resume_score === null ? null : Number(row.resume_score),
      })),
      pagination: { page, pageSize, total: Number(count.rows[0].total) },
    });
  }));

  router.post('/students/import', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const parsed = importSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a batch and 1-500 valid student rows.');

    const batch = await pool.query(
      `SELECT id, institution_id FROM batches WHERE id = $1`,
      [parsed.data.batchId],
    );
    if (!batch.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Batch not found.');
    const scoped = await placementScope(pool, request.authenticatedUser!.id, batch.rows[0].institution_id);
    if (!scoped.length) return sendError(response, 404, 'NOT_FOUND', 'Batch not found.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const imported = [];
      const skipped = [];
      for (const student of parsed.data.students) {
        const existing = await client.query('SELECT id FROM users WHERE email = $1', [student.email]);
        // Existing accounts are never overwritten by a bulk import: a placement team
        // must not be able to change a student's name or credentials in bulk.
        if (existing.rowCount) { skipped.push({ email: student.email, reason: 'account_exists' }); continue; }

        const inserted = await client.query(
          `INSERT INTO users (email, password_hash, name, email_verified_at)
           VALUES ($1, $2, $3, now()) RETURNING id`,
          // Placeholder hash: the student must complete the reset flow before
          // the account can be used, so no usable password is ever imported.
          [student.email, 'import-pending-password-reset', student.name],
        );
        const userId = inserted.rows[0].id;
        const roleId = await client.query(`SELECT id FROM roles WHERE slug = 'candidate'`);
        if (roleId.rowCount) {
          await client.query(
            'INSERT INTO user_roles (user_id, role_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [userId, roleId.rows[0].id],
          );
        }
        await client.query(
          `INSERT INTO candidate_profiles (user_id, institution_id, batch_id, branch, graduation_year, cgpa)
           VALUES ($1, $2, $3, $4, $5, $6)
           ON CONFLICT (user_id) DO UPDATE SET batch_id = EXCLUDED.batch_id, cgpa = EXCLUDED.cgpa`,
          [userId, batch.rows[0].institution_id, batch.rows[0].id,
            student.branch ?? null, student.graduationYear ?? null, student.cgpa ?? null],
        );
        imported.push({ id: userId, email: student.email, name: student.name });
      }
      await client.query('COMMIT');
      response.status(201).json({ imported, skipped, counts: { imported: imported.length, skipped: skipped.length } });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { });
      throw error;
    } finally {
      client.release();
    }
  }));

  // ---------------------------------------------------------------------
  // Drives
  // ---------------------------------------------------------------------

  router.get('/drives', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) return response.json({ drives: [] });
    const result = await pool.query(
      `SELECT d.id, d.title, d.status, d.minimum_cgpa::float8 AS minimum_cgpa,
         d.eligible_branches, d.graduation_years, d.opens_at, d.closes_at, d.created_at,
         i.name AS institution, j.title AS job_title, cp.name AS company,
         (SELECT count(*)::int FROM applications a WHERE a.job_id = d.job_id) AS applicants,
         (SELECT count(*)::int FROM outcome_records o
          WHERE o.job_id = d.job_id AND o.outcome = 'offer') AS offers
       FROM placement_drives d
       JOIN institutions i ON i.id = d.institution_id
       JOIN jobs j ON j.id = d.job_id
       JOIN company_profiles cp ON cp.id = j.company_id
       WHERE d.institution_id = ANY($1::uuid[])
       ORDER BY d.created_at DESC`,
      [scoped],
    );
    response.json({ drives: result.rows });
  }));

  router.post('/drives', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const parsed = driveSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid drive details.');
    const scoped = await placementScope(pool, request.authenticatedUser!.id, parsed.data.institutionId);
    if (!scoped.length) return sendError(response, 404, 'NOT_FOUND', 'Institution not found.');

    const job = await pool.query('SELECT id FROM jobs WHERE id = $1', [parsed.data.jobId]);
    if (!job.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Job not found.');

    const duplicate = await pool.query(
      'SELECT id FROM placement_drives WHERE institution_id = $1 AND job_id = $2',
      [parsed.data.institutionId, parsed.data.jobId],
    );
    if (duplicate.rowCount) return sendError(response, 409, 'DRIVE_EXISTS', 'This job is already a drive for the institution.');

    const result = await pool.query(
      `INSERT INTO placement_drives (
        institution_id, job_id, created_by, title, status, minimum_cgpa,
        eligible_branches, graduation_years, opens_at, closes_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
      [parsed.data.institutionId, parsed.data.jobId, request.authenticatedUser!.id, parsed.data.title,
      parsed.data.status, parsed.data.minimumCgpa ?? null, parsed.data.eligibleBranches,
      parsed.data.graduationYears, parsed.data.opensAt ?? null, parsed.data.closesAt ?? null],
    );
    response.status(201).json({ driveId: result.rows[0].id });
  }));

  router.patch('/drives/:driveId', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const driveId = uuidSchema.safeParse(request.params.driveId);
    const parsed = drivePatchSchema.safeParse(request.body);
    if (!driveId.success || !parsed.success || !Object.keys(parsed.data).length) {
      return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a valid drive ID and at least one field.');
    }
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    const values: unknown[] = [driveId.data, scoped];
    const assignments: string[] = [];
    const fields: Array<[keyof typeof parsed.data, string]> = [
      ['title', 'title'], ['minimumCgpa', 'minimum_cgpa'], ['eligibleBranches', 'eligible_branches'],
      ['graduationYears', 'graduation_years'], ['opensAt', 'opens_at'], ['closesAt', 'closes_at'], ['status', 'status'],
    ];
    for (const [key, column] of fields) {
      const value = parsed.data[key];
      if (value === undefined) continue;
      values.push(value);
      assignments.push(`${column} = $${values.length}`);
    }
    const result = await pool.query(
      `UPDATE placement_drives SET ${assignments.join(', ')}
       WHERE id = $1 AND institution_id = ANY($2::uuid[]) RETURNING id`,
      values,
    );
    if (!result.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Drive not found.');
    response.json({ driveId: driveId.data, updated: Object.keys(parsed.data) });
  }));

  // ---------------------------------------------------------------------
  // Assignments — push assessments to students with a deadline
  // ---------------------------------------------------------------------

  router.get('/assignments', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) return response.json({ assignments: [] });
    const result = await pool.query(
      `SELECT a.id, a.title, asg.due_at, asg.created_at,
         u.name AS candidate, u.email,
         (SELECT count(*)::int FROM assessment_attempts at
          WHERE at.assessment_id = a.id AND at.candidate_id = asg.candidate_id) AS attempts,
         (SELECT max(at.submitted_at) FROM assessment_attempts at
          WHERE at.assessment_id = a.id AND at.candidate_id = asg.candidate_id) AS completed_at
       FROM assessment_assignments asg
       JOIN assessments a ON a.id = asg.assessment_id
       JOIN users u ON u.id = asg.candidate_id
       JOIN candidate_profiles cp ON cp.user_id = asg.candidate_id
       WHERE cp.institution_id = ANY($1::uuid[])
       ORDER BY asg.created_at DESC
       LIMIT 200`,
      [scoped],
    );
    response.json({ assignments: result.rows });
  }));

  router.post('/assignments', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const parsed = assignmentSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide an assessment and 1-500 candidate ids.');

    const assessment = await pool.query('SELECT id FROM assessments WHERE id = $1', [parsed.data.assessmentId]);
    if (!assessment.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Assessment not found.');

    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) return sendError(response, 404, 'NOT_FOUND', 'No institution scope.');

    // Only students in the placement's own institutions can be assigned.
    const eligible = await pool.query(
      `SELECT cp.user_id FROM candidate_profiles cp
       WHERE cp.user_id = ANY($1::uuid[]) AND cp.institution_id = ANY($2::uuid[])`,
      [parsed.data.candidateIds, scoped],
    );
    const eligibleIds = eligible.rows.map((row) => row.user_id);
    if (!eligibleIds.length) return sendError(response, 404, 'NOT_FOUND', 'None of the selected candidates are in your institution.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const candidateId of eligibleIds) {
        await client.query(
          `INSERT INTO assessment_assignments (assessment_id, candidate_id, assigned_by, due_at)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (assessment_id, candidate_id) DO UPDATE SET due_at = EXCLUDED.due_at`,
          [parsed.data.assessmentId, candidateId, request.authenticatedUser!.id, parsed.data.dueAt ?? null],
        );
        await client.query(
          `INSERT INTO notifications (user_id, notification_type, title, body, payload)
           VALUES ($1, 'assessment_assigned', 'New practice assessment assigned', $2, $3::jsonb)
           ON CONFLICT (user_id, notification_type, title, body) DO NOTHING`,
          [candidateId, 'Your placement cell assigned a practice assessment.',
            JSON.stringify({ assessmentId: parsed.data.assessmentId, dueAt: parsed.data.dueAt ?? null })],
        );
      }
      await client.query('COMMIT');
      response.status(201).json({ assigned: eligibleIds.length, requested: parsed.data.candidateIds.length });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { });
      throw error;
    } finally {
      client.release();
    }
  }));

  // ---------------------------------------------------------------------
  // Placement outcomes
  // ---------------------------------------------------------------------

  router.get('/outcomes', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    if (!scoped.length) return response.json({ outcomes: [], summary: [] });
    const [rows, summary] = await Promise.all([
      pool.query(
        `SELECT o.id, o.outcome, o.recorded_at, u.name AS candidate, j.title AS job_title, cp.name AS company
         FROM outcome_records o
         JOIN users u ON u.id = o.candidate_id
         JOIN candidate_profiles pr ON pr.user_id = o.candidate_id
         LEFT JOIN jobs j ON j.id = o.job_id
         LEFT JOIN company_profiles cp ON cp.id = j.company_id
         WHERE pr.institution_id = ANY($1::uuid[])
         ORDER BY o.recorded_at DESC LIMIT 100`,
        [scoped],
      ),
      pool.query(
        `SELECT o.outcome, count(*)::int AS total
         FROM outcome_records o
         JOIN candidate_profiles pr ON pr.user_id = o.candidate_id
         WHERE pr.institution_id = ANY($1::uuid[])
         GROUP BY o.outcome`,
        [scoped],
      ),
    ]);
    response.json({ outcomes: rows.rows, summary: summary.rows });
  }));

  router.post('/outcomes', authenticate, placementOnly, asyncHandler(async (request, response) => {
    const parsed = outcomeSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a candidate and a valid outcome.');

    const scoped = await placementScope(pool, request.authenticatedUser!.id);
    const candidate = await pool.query(
      'SELECT user_id FROM candidate_profiles WHERE user_id = $1 AND institution_id = ANY($2::uuid[])',
      [parsed.data.candidateId, scoped],
    );
    if (!candidate.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Candidate not found in your institution.');

    const result = await pool.query(
      `INSERT INTO outcome_records (candidate_id, job_id, outcome, recorded_by)
       VALUES ($1, $2, $3, $4) RETURNING id, outcome, recorded_at`,
      [parsed.data.candidateId, parsed.data.jobId ?? null, parsed.data.outcome, request.authenticatedUser!.id],
    );
    response.status(201).json({ outcome: result.rows[0] });
  }));

  return router;
}
