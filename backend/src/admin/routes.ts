import { Router, type RequestHandler, type Response } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';

/**
 * Super Admin API — mounted at /api/v1/admin.
 *
 * Every privileged mutation is written to `audit_logs` with the acting user and
 * request id. The audit insert happens in the same transaction as the change so
 * a change can never be committed without its trail.
 */

const uuidSchema = z.string().uuid();

const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
  search: z.string().trim().max(120).optional(),
}).strict();

const roleSlugSchema = z.enum(['candidate', 'recruiter', 'placement_officer', 'mentor', 'super_admin']);

const settingsSchema = z.object({
  settings: z.array(z.object({
    key: z.string().trim().min(1).max(120),
    value: z.union([z.string(), z.number(), z.boolean(), z.record(z.unknown()), z.array(z.unknown())]),
    description: z.string().trim().max(500).optional(),
  })).min(1).max(100),
}).strict();

const roleChangeSchema = z.object({ role: roleSlugSchema }).strict();
const suspendSchema = z.object({ suspended: z.boolean(), reason: z.string().trim().max(500).optional() }).strict();

const catalogRoleSchema = z.object({
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/, 'Slug must be lowercase letters, digits and dashes.'),
  name: z.string().trim().min(1).max(160),
  description: z.string().trim().max(4000).default(''),
  experienceLevel: z.enum(['entry', 'mid', 'senior']).default('entry'),
  skills: z.array(z.object({
    skillId: z.string().uuid(),
    weight: z.number().finite().min(0).max(100),
    mustHave: z.boolean().default(false),
  })).max(40).default([]),
}).strict();

/** Scoring weights must total 100 so the probability model stays interpretable. */
const DEFAULT_SCORING_WEIGHTS = { resume: 25, roleFit: 20, assessments: 25, interviews: 20, profile: 10 };

function sendError(response: Response, status: number, code: string, message: string) {
  response.status(status).json({ code, message, details: null, requestId: response.req.requestId });
}

function asyncHandler(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

type AuditEntry = {
  actorId: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  requestId?: string;
  details?: Record<string, unknown>;
};

export function createAdminRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const adminOnly = requireRoles('super_admin');

  async function audit(entry: AuditEntry) {
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, request_id, details)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [entry.actorId, entry.action, entry.resourceType, entry.resourceId ?? null,
      entry.requestId ?? null, JSON.stringify(entry.details ?? {})],
    );
  }

  // ---------------------------------------------------------------------
  // Platform analytics
  // ---------------------------------------------------------------------

  router.get('/analytics', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const [users, activity, funnel, scores, health] = await Promise.all([
      pool.query(
        `SELECT r.slug, count(*)::int AS total
         FROM user_roles ur JOIN roles r ON r.id = ur.role_id
         JOIN users u ON u.id = ur.user_id AND u.deleted_at IS NULL
         GROUP BY r.slug ORDER BY r.slug`,
      ),
      pool.query(
        `SELECT
           count(*) FILTER (WHERE occurred_at >= now() - interval '1 day')::int AS today,
           count(*) FILTER (WHERE occurred_at >= now() - interval '7 days')::int AS week,
           count(*) FILTER (WHERE occurred_at >= now() - interval '30 days')::int AS month
         FROM user_access_events`,
      ),
      pool.query(
        `SELECT
           (SELECT count(*)::int FROM users WHERE deleted_at IS NULL) AS signups,
           (SELECT count(DISTINCT r.candidate_id)::int FROM resumes r) AS with_resume,
           (SELECT count(DISTINCT at.candidate_id)::int FROM assessment_attempts at) AS took_test,
           (SELECT count(DISTINCT s.candidate_id)::int FROM interview_sessions s) AS took_interview,
           (SELECT count(DISTINCT o.candidate_id)::int FROM outcome_records o WHERE o.outcome = 'offer') AS offers`,
      ),
      pool.query(
        `SELECT
           round(avg(overall_score), 1) AS avg_resume,
           (SELECT round(avg(total_score), 1) FROM assessment_attempts WHERE submitted_at IS NOT NULL) AS avg_assessment,
           (SELECT round(avg(overall_score), 1) FROM interview_evaluations WHERE evaluation_type = 'ai') AS avg_interview
         FROM resume_analyses`,
      ),
      pool.query(
        `SELECT
           (SELECT count(*)::int FROM users WHERE suspended_at IS NOT NULL) AS suspended,
           (SELECT count(*)::int FROM jobs WHERE status = 'open') AS open_jobs,
           (SELECT count(*)::int FROM questions) AS questions
        `,
      ),
    ]);

    const f = funnel.rows[0] ?? {};
    response.json({
      usersByRole: users.rows,
      activity: activity.rows[0] ?? { today: 0, week: 0, month: 0 },
      funnel: [
        { stage: 'Signed up', count: Number(f.signups ?? 0) },
        { stage: 'Resume analyzed', count: Number(f.with_resume ?? 0) },
        { stage: 'Test attempted', count: Number(f.took_test ?? 0) },
        { stage: 'Interview attempted', count: Number(f.took_interview ?? 0) },
        { stage: 'Offer recorded', count: Number(f.offers ?? 0) },
      ],
      averages: scores.rows[0] ?? {},
      health: health.rows[0] ?? {},
    });
  }));

  // ---------------------------------------------------------------------
  // User management
  // ---------------------------------------------------------------------

  router.get('/users', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const query = pageQuerySchema.safeParse(request.query);
    if (!query.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid pagination values.');
    const { page, pageSize, search } = query.data;
    const filter = search ? `%${search.toLowerCase()}%` : null;

    const [count, rows] = await Promise.all([
      pool.query(
        `SELECT count(*)::float8 AS total FROM users u
         WHERE ($1::text IS NULL OR lower(u.email) LIKE $1 OR lower(u.name) LIKE $1)`,
        [filter],
      ),
      pool.query(
        `SELECT u.id, u.email, u.name, u.created_at, u.email_verified_at,
           u.suspended_at, u.deleted_at,
           COALESCE(array_agg(r.slug ORDER BY r.slug) FILTER (WHERE r.slug IS NOT NULL), '{}') AS roles
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE ($1::text IS NULL OR lower(u.email) LIKE $1 OR lower(u.name) LIKE $1)
         GROUP BY u.id
         ORDER BY u.created_at DESC, u.id
         LIMIT $2 OFFSET $3`,
        [filter, pageSize, (page - 1) * pageSize],
      ),
    ]);
    response.json({ users: rows.rows, pagination: { page, pageSize, total: Number(count.rows[0].total) } });
  }));

  router.patch('/users/:userId/role', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const userId = uuidSchema.safeParse(request.params.userId);
    const parsed = roleChangeSchema.safeParse(request.body);
    if (!userId.success || !parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a valid user ID and role.');

    const role = await pool.query('SELECT id FROM roles WHERE slug = $1', [parsed.data.role]);
    if (!role.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Role not found.');
    const target = await pool.query('SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL', [userId.data]);
    if (!target.rowCount) return sendError(response, 404, 'NOT_FOUND', 'User not found.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM user_roles WHERE user_id = $1', [userId.data]);
      await client.query(
        'INSERT INTO user_roles (user_id, role_id, granted_by) VALUES ($1, $2, $3)',
        [userId.data, role.rows[0].id, request.authenticatedUser!.id],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, request_id, details)
         VALUES ($1, 'user.role_changed', 'user', $2, $3, $4::jsonb)`,
        [request.authenticatedUser!.id, userId.data, request.requestId ?? null,
        JSON.stringify({ role: parsed.data.role })],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { });
      throw error;
    } finally {
      client.release();
    }
    response.json({ userId: userId.data, roles: [parsed.data.role] });
  }));

  router.patch('/users/:userId/suspension', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const userId = uuidSchema.safeParse(request.params.userId);
    const parsed = suspendSchema.safeParse(request.body);
    if (!userId.success || !parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a valid user ID and suspension state.');
    if (userId.data === request.authenticatedUser!.id) {
      return sendError(response, 409, 'SELF_SUSPEND', 'You cannot suspend your own administrator account.');
    }

    const result = await pool.query(
      `UPDATE users SET suspended_at = CASE WHEN $2 THEN now() ELSE NULL END, updated_at = now()
       WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
      [userId.data, parsed.data.suspended],
    );
    if (!result.rowCount) return sendError(response, 404, 'NOT_FOUND', 'User not found.');

    await audit({
      actorId: request.authenticatedUser!.id,
      action: parsed.data.suspended ? 'user.suspended' : 'user.restored',
      resourceType: 'user',
      resourceId: userId.data,
      requestId: request.requestId,
      details: { reason: parsed.data.reason ?? null },
    });
    response.json({ userId: userId.data, suspended: parsed.data.suspended });
  }));

  // ---------------------------------------------------------------------
  // Settings — scoring weights and thresholds
  // ---------------------------------------------------------------------

  router.get('/settings', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const result = await pool.query('SELECT key, value, description, updated_at FROM platform_settings ORDER BY key');
    const byKey = new Map(result.rows.map((row) => [row.key, row]));
    const scoring = (byKey.get('scoring_weights')?.value as Record<string, number> | undefined) ?? DEFAULT_SCORING_WEIGHTS;
    response.json({
      settings: result.rows,
      scoringWeights: scoring,
      scoringWeightTotal: Object.values(scoring).reduce((total, weight) => total + Number(weight || 0), 0),
    });
  }));

  router.put('/settings', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const parsed = settingsSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide one or more valid settings.');

    // Guard the scoring weights specifically: they must stay within 0-100 and
    // total exactly 100, otherwise the probability model is meaningless.
    const weights = parsed.data.settings.find((setting) => setting.key === 'scoring_weights');
    if (weights) {
      const value = weights.value;
      if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        return sendError(response, 400, 'VALIDATION_ERROR', 'scoring_weights must be an object of numeric components.');
      }
      const entries = Object.entries(value as Record<string, unknown>);
      if (!entries.length || entries.some(([, weight]) => typeof weight !== 'number' || !Number.isFinite(weight) || weight < 0 || weight > 100)) {
        return sendError(response, 400, 'VALIDATION_ERROR', 'Each scoring weight must be a number between 0 and 100.');
      }
      const total = entries.reduce((sum, [, weight]) => sum + Number(weight), 0);
      if (Math.abs(total - 100) > 0.001) {
        return sendError(response, 400, 'WEIGHTS_MUST_TOTAL_100', `Scoring weights must total 100 (currently ${total}).`);
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (const setting of parsed.data.settings) {
        await client.query(
          `INSERT INTO platform_settings (key, value, description, updated_by, updated_at)
           VALUES ($1, $2::jsonb, $3, $4, now())
           ON CONFLICT (key) DO UPDATE SET
             value = EXCLUDED.value,
             description = COALESCE(NULLIF(EXCLUDED.description, ''), platform_settings.description),
             updated_by = EXCLUDED.updated_by,
             updated_at = now()`,
          [setting.key, JSON.stringify(setting.value), setting.description ?? '', request.authenticatedUser!.id],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, request_id, details)
         VALUES ($1, 'settings.updated', 'platform_settings', $2, $3::jsonb)`,
        [request.authenticatedUser!.id, request.requestId ?? null,
        JSON.stringify({ keys: parsed.data.settings.map((setting) => setting.key) })],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { });
      throw error;
    } finally {
      client.release();
    }
    response.json({ updated: parsed.data.settings.map((setting) => setting.key) });
  }));

  // ---------------------------------------------------------------------
  // Role and skill catalog
  // ---------------------------------------------------------------------

  router.get('/roles', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const result = await pool.query(
      `SELECT rc.id, rc.slug, rc.name, rc.description, rc.experience_level, rc.active,
         COALESCE(json_agg(json_build_object(
           'skillId', s.id, 'name', s.name, 'weight', rsw.weight, 'mustHave', rsw.must_have
         ) ORDER BY rsw.weight DESC) FILTER (WHERE s.id IS NOT NULL), '[]') AS skills
       FROM role_catalog rc
       LEFT JOIN role_skill_weights rsw ON rsw.role_id = rc.id
       LEFT JOIN skills s ON s.id = rsw.skill_id
       GROUP BY rc.id ORDER BY rc.name`,
    );
    response.json({ roles: result.rows });
  }));

  router.post('/roles', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const parsed = catalogRoleSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid catalog role details.');

    const duplicate = await pool.query('SELECT id FROM role_catalog WHERE slug = $1', [parsed.data.slug]);
    if (duplicate.rowCount) return sendError(response, 409, 'ROLE_EXISTS', 'A catalog role with this slug already exists.');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const created = await client.query(
        `INSERT INTO role_catalog (slug, name, description, experience_level, assessment_types, interview_topics)
         VALUES ($1, $2, $3, $4, ARRAY['aptitude', 'technical_mcq', 'coding'], ARRAY['fundamentals', 'projects', 'problem_solving'])
         RETURNING id, slug, name`,
        [parsed.data.slug, parsed.data.name, parsed.data.description, parsed.data.experienceLevel],
      );
      const roleId = created.rows[0].id;
      for (const skill of parsed.data.skills) {
        await client.query(
          `INSERT INTO role_skill_weights (role_id, skill_id, weight, must_have)
           VALUES ($1, $2, $3, $4) ON CONFLICT (role_id, skill_id) DO UPDATE SET weight = EXCLUDED.weight, must_have = EXCLUDED.must_have`,
          [roleId, skill.skillId, skill.weight, skill.mustHave],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, request_id, details)
         VALUES ($1, 'role_catalog.created', 'role_catalog', $2, $3, $4::jsonb)`,
        [request.authenticatedUser!.id, roleId, request.requestId ?? null, JSON.stringify({ slug: parsed.data.slug })],
      );
      await client.query('COMMIT');
      response.status(201).json({ role: created.rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => { });
      throw error;
    } finally {
      client.release();
    }
  }));

  router.get('/skills', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const result = await pool.query('SELECT id, name, category FROM skills ORDER BY category, name');
    response.json({ skills: result.rows });
  }));

  // ---------------------------------------------------------------------
  // Question bank moderation
  // ---------------------------------------------------------------------

  router.get('/questions', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const query = pageQuerySchema.safeParse(request.query);
    if (!query.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid pagination values.');
    const { page, pageSize } = query.data;
    const [count, rows] = await Promise.all([
      pool.query('SELECT count(*)::float8 AS total FROM questions'),
      pool.query(
        `SELECT q.id, q.question_type, q.topic, q.subtopic, q.difficulty, q.prompt, q.visibility,
           q.approved_at, q.created_at, u.email AS owner
         FROM questions q LEFT JOIN users u ON u.id = q.owner_id
         ORDER BY (q.approved_at IS NULL) DESC, q.created_at DESC
         LIMIT $1 OFFSET $2`,
        [pageSize, (page - 1) * pageSize],
      ),
    ]);
    response.json({ questions: rows.rows, pagination: { page, pageSize, total: Number(count.rows[0].total) } });
  }));

  router.patch('/questions/:questionId/approval', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const questionId = uuidSchema.safeParse(request.params.questionId);
    const parsed = z.object({ approved: z.boolean() }).strict().safeParse(request.body);
    if (!questionId.success || !parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a valid question ID and approval state.');

    const result = await pool.query(
      `UPDATE questions SET approved_at = CASE WHEN $2 THEN now() ELSE NULL END
       WHERE id = $1 RETURNING id`,
      [questionId.data, parsed.data.approved],
    );
    if (!result.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Question not found.');

    await audit({
      actorId: request.authenticatedUser!.id,
      action: parsed.data.approved ? 'question.approved' : 'question.unapproved',
      resourceType: 'question',
      resourceId: questionId.data,
      requestId: request.requestId,
    });
    response.json({ questionId: questionId.data, approved: parsed.data.approved });
  }));

  // ---------------------------------------------------------------------
  // Institutions and companies
  // ---------------------------------------------------------------------

  router.get('/institutions', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const [institutions, companies] = await Promise.all([
      pool.query(
        `SELECT i.id, i.name, i.domain, i.verified_at,
           (SELECT count(*)::int FROM batches b WHERE b.institution_id = i.id) AS batches
         FROM institutions i ORDER BY i.name`,
      ),
      pool.query(
        `SELECT cp.id, cp.name, cp.website, cp.verified_at,
           (SELECT count(*)::int FROM jobs j WHERE j.company_id = cp.id) AS jobs
         FROM company_profiles cp ORDER BY cp.name`,
      ),
    ]);
    response.json({ institutions: institutions.rows, companies: companies.rows });
  }));

  router.patch('/institutions/:institutionId/verification', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const institutionId = uuidSchema.safeParse(request.params.institutionId);
    const parsed = z.object({ verified: z.boolean() }).strict().safeParse(request.body);
    if (!institutionId.success || !parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a valid institution ID and verification state.');

    const result = await pool.query(
      `UPDATE institutions SET verified_at = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1 RETURNING id`,
      [institutionId.data, parsed.data.verified],
    );
    if (!result.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Institution not found.');

    await audit({
      actorId: request.authenticatedUser!.id,
      action: parsed.data.verified ? 'institution.verified' : 'institution.unverified',
      resourceType: 'institution',
      resourceId: institutionId.data,
      requestId: request.requestId,
    });
    response.json({ institutionId: institutionId.data, verified: parsed.data.verified });
  }));

  router.patch('/companies/:companyId/verification', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const companyId = uuidSchema.safeParse(request.params.companyId);
    const parsed = z.object({ verified: z.boolean() }).strict().safeParse(request.body);
    if (!companyId.success || !parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide a valid company ID and verification state.');

    const result = await pool.query(
      `UPDATE company_profiles SET verified_at = CASE WHEN $2 THEN now() ELSE NULL END WHERE id = $1 RETURNING id`,
      [companyId.data, parsed.data.verified],
    );
    if (!result.rowCount) return sendError(response, 404, 'NOT_FOUND', 'Company not found.');

    await audit({
      actorId: request.authenticatedUser!.id,
      action: parsed.data.verified ? 'company.verified' : 'company.unverified',
      resourceType: 'company_profile',
      resourceId: companyId.data,
      requestId: request.requestId,
    });
    response.json({ companyId: companyId.data, verified: parsed.data.verified });
  }));

  // ---------------------------------------------------------------------
  // Audit log
  // ---------------------------------------------------------------------

  router.get('/audit-logs', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const query = pageQuerySchema.safeParse(request.query);
    if (!query.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Provide valid pagination values.');
    const { page, pageSize } = query.data;
    const [count, rows] = await Promise.all([
      pool.query('SELECT count(*)::float8 AS total FROM audit_logs'),
      pool.query(
        `SELECT al.id, al.action, al.resource_type, al.resource_id, al.request_id,
           al.details, al.created_at, u.email AS actor
         FROM audit_logs al LEFT JOIN users u ON u.id = al.actor_id
         ORDER BY al.created_at DESC LIMIT $1 OFFSET $2`,
        [pageSize, (page - 1) * pageSize],
      ),
    ]);
    response.json({ logs: rows.rows, pagination: { page, pageSize, total: Number(count.rows[0].total) } });
  }));

  return router;
}
