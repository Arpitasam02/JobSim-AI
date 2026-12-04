import { Router, type RequestHandler } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';

/**
 * Platform-admin console extension — mounted under /api/v1/admin.
 *
 * Compliments the original admin router (analytics, users, settings, roles,
 * question approval, audit log) with the operational surfaces the rebuilt UI
 * needs: announcements, a full user directory with role grants, and a health
 * probe that the admin dashboard tiles read.
 */
export function createAdminConsoleRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const adminOnly = requireRoles('super_admin');

  function asyncHandler(handler: RequestHandler): RequestHandler {
    return (request, response, next) => {
      Promise.resolve(handler(request, response, next)).catch(next);
    };
  }

  function bad(response: Parameters<RequestHandler>[1], message: string) {
    return response.status(400).json({ code: 'VALIDATION_ERROR', message, details: null, requestId: response.req.requestId });
  }

  // ---------------------------------------------------------------------
  // Announcements
  // ---------------------------------------------------------------------

  const announcementSchema = z.object({
    title: z.string().trim().min(1).max(160),
    body: z.string().trim().min(1).max(4000),
    audience: z.enum(['all', 'candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin']).default('all'),
    expiresAt: z.string().datetime().nullable().optional(),
  }).strict();

  router.get('/announcements', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const result = await pool.query(
      `SELECT a.id, a.title, a.body, a.audience, a.active, a.expires_at, a.created_at,
         u.name AS author
       FROM announcements a LEFT JOIN users u ON u.id = a.created_by
       ORDER BY a.active DESC, a.created_at DESC LIMIT 100`,
    );
    response.json({ announcements: result.rows });
  }));

  router.post('/announcements', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const parsed = announcementSchema.safeParse(request.body);
    if (!parsed.success) return bad(response, 'Provide a title, body and an audience.');
    const result = await pool.query(
      `INSERT INTO announcements (title, body, audience, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING id, title, body, audience, active, created_at`,
      [parsed.data.title, parsed.data.body, parsed.data.audience,
      request.authenticatedUser!.id, parsed.data.expiresAt ?? null],
    );
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, details)
       VALUES ($1, 'announcement.created', 'announcement', $2, $3::jsonb)`,
      [request.authenticatedUser!.id, result.rows[0].id, JSON.stringify({ audience: parsed.data.audience })],
    ).catch(() => { });
    response.status(201).json({ announcement: result.rows[0] });
  }));

  router.patch('/announcements/:id', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const parsed = z.object({ active: z.boolean() }).strict().safeParse(request.body);
    if (!parsed.success) return bad(response, 'Provide an active flag.');
    const result = await pool.query(
      'UPDATE announcements SET active = $2 WHERE id = $1 RETURNING id, active',
      [request.params.id, parsed.data.active],
    );
    if (!result.rowCount) return response.status(404).json({ code: 'NOT_FOUND', message: 'Announcement not found.', details: null, requestId: request.requestId });
    response.json({ announcement: result.rows[0] });
  }));

  // ---------------------------------------------------------------------
  // User directory
  // ---------------------------------------------------------------------

  router.get('/directory', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const query = z.object({
      role: z.enum(['all', 'candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin']).default('all'),
      search: z.string().trim().max(120).default(''),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }).safeParse(request.query);
    if (!query.success) return bad(response, 'Choose valid filters.');
    const { role, search, page, pageSize } = query.data;

    const clauses = ['u.deleted_at IS NULL'];
    const values: unknown[] = [];
    if (role !== 'all') {
      values.push(role);
      clauses.push(`EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = u.id AND r.slug = $${values.length})`);
    }
    if (search) {
      values.push(`%${search}%`);
      clauses.push(`(u.name ILIKE $${values.length} OR u.email ILIKE $${values.length})`);
    }
    const where = clauses.join(' AND ');
    const [rows, count] = await Promise.all([
      pool.query(
        `SELECT u.id, u.name, u.email, u.email_verified_at, u.suspended_at, u.created_at,
           COALESCE(array_agg(r.slug ORDER BY r.slug) FILTER (WHERE r.slug IS NOT NULL), '{}') AS roles,
           (SELECT count(*)::int FROM resumes rs WHERE rs.candidate_id = u.id) AS resumes
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE ${where}
         GROUP BY u.id
         ORDER BY u.created_at DESC
         LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, pageSize, (page - 1) * pageSize],
      ),
      pool.query(`SELECT count(*)::float8 AS total FROM users u WHERE ${where}`, values),
    ]);
    response.json({
      users: rows.rows,
      pagination: { page, pageSize, total: Number(count.rows[0].total) },
    });
  }));

  router.post('/users/:userId/roles', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const parsed = z.object({
      role: z.enum(['candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin']),
      grant: z.boolean(),
    }).strict().safeParse(request.body);
    if (!parsed.success) return bad(response, 'Provide a role and grant flag.');
    const roleRow = await pool.query('SELECT id FROM roles WHERE slug = $1', [parsed.data.role]);
    if (!roleRow.rowCount) return response.status(404).json({ code: 'NOT_FOUND', message: 'Role not found.', details: null, requestId: request.requestId });
    if (parsed.data.grant) {
      await pool.query(
        `INSERT INTO user_roles (user_id, role_id, granted_by) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [request.params.userId, roleRow.rows[0].id, request.authenticatedUser!.id],
      );
    } else {
      await pool.query('DELETE FROM user_roles WHERE user_id = $1 AND role_id = $2', [request.params.userId, roleRow.rows[0].id]);
    }
    await pool.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, details)
       VALUES ($1, 'user.role_changed', 'user', $2, $3::jsonb)`,
      [request.authenticatedUser!.id, request.params.userId, JSON.stringify({ role: parsed.data.role, grant: parsed.data.grant })],
    ).catch(() => { });
    response.json({ updated: true });
  }));

  // ---------------------------------------------------------------------
  // Platform health — one call powers the admin status tiles
  // ---------------------------------------------------------------------

  router.get('/health', authenticate, adminOnly, asyncHandler(async (_request, response) => {
    const [db, counts, jobs, engagement, aiHealth] = await Promise.all([
      pool.query('SELECT now() AS server_time, pg_database_size(current_database())::float8 AS database_bytes'),
      pool.query(
        `SELECT
           (SELECT count(*) FROM users WHERE deleted_at IS NULL)::int AS users,
           (SELECT count(*) FROM users WHERE suspended_at IS NOT NULL)::int AS suspended,
           (SELECT count(*) FROM resumes)::int AS resumes,
           (SELECT count(*) FROM resume_analyses)::int AS analyses,
           (SELECT count(*) FROM assessment_attempts)::int AS attempts,
           (SELECT count(*) FROM interview_sessions)::int AS interviews,
           (SELECT count(*) FROM applications)::int AS applications`,
      ),
      pool.query(`SELECT count(*) FILTER (WHERE status = 'open')::int AS open, count(*) FILTER (WHERE status = 'draft')::int AS draft FROM jobs`),
      pool.query(
        `SELECT COALESCE(SUM(points), 0)::int AS week_points,
           count(DISTINCT user_id)::int AS active_users
         FROM engagement_events WHERE created_at >= now() - interval '7 days'`,
      ),
      fetch(`${process.env.AI_SERVICE_URL ?? 'http://localhost:8000'}/health`, { signal: AbortSignal.timeout(2500) })
        .then((result) => ({ status: result.ok ? 'up' : 'degraded' }))
        .catch(() => ({ status: 'down' })),
    ]);

    response.json({
      database: { status: 'up', serverTime: db.rows[0].server_time, sizeBytes: Number(db.rows[0].database_bytes) },
      aiService: aiHealth,
      counts: counts.rows[0],
      jobs: jobs.rows[0],
      engagement: engagement.rows[0],
    });
  }));

  // ---------------------------------------------------------------------
  // Skill catalogue (the admin can add skills roadmap plans depend on)
  // ---------------------------------------------------------------------

  router.post('/skills', authenticate, adminOnly, asyncHandler(async (request, response) => {
    const parsed = z.object({
      name: z.string().trim().min(1).max(80),
      category: z.string().trim().min(1).max(80).default('general'),
      discipline: z.string().trim().min(1).max(80).default('general'),
    }).strict().safeParse(request.body);
    if (!parsed.success) return bad(response, 'Provide a skill name.');
    const result = await pool.query(
      `INSERT INTO skills (name, category, discipline) VALUES ($1, $2, $3)
       ON CONFLICT (name) DO UPDATE SET category = EXCLUDED.category, discipline = EXCLUDED.discipline
       RETURNING id, name, category, discipline`,
      [parsed.data.name, parsed.data.category, parsed.data.discipline],
    );
    response.status(201).json({ skill: result.rows[0] });
  }));

  return router;
}
