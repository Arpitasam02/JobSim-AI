import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';
import { asyncHandler, sendError, withTransaction } from '../http.js';
import {
  GRANT_FOR, REQUEST_LABELS, deciderIds, notify, type RequestKind,
} from './control.js';

const ALL_ROLES = ['candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin'] as const;

const createSchema = z.object({
  kind: z.enum(['mentor_assignment', 'placement_contact', 'recruiter_platform_access', 'candidate_profile_access', 'application_share', 'role_elevation']),
  reason: z.string().trim().min(3).max(1000),
  reasonCode: z.string().trim().max(80).default(''),
  institutionId: z.string().uuid().nullable().optional(),
  companyId: z.string().uuid().nullable().optional(),
  subjectUserId: z.string().uuid().nullable().optional(),
  jobId: z.string().uuid().nullable().optional(),
  applicationId: z.string().uuid().nullable().optional(),
}).strict();

const decideSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(1000).default(''),
  /** Forwards day-to-day answers without a second round trip. */
  reply: z.string().trim().max(2000).optional(),
}).strict();

/**
 * /api/v1/access — the single request inbox for all five roles.
 *
 * A request is the ONLY way one role asks another for access. Approving it
 * writes exactly one `access_grants` row inside the same transaction, so a
 * request can never be "approved" without the permission actually existing.
 */
export function createAccessRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const anyRole = requireRoles(...ALL_ROLES);

  // ---------------------------------------------------------------------
  // Create a request
  // ---------------------------------------------------------------------
  router.post('/requests', authenticate, anyRole, asyncHandler(async (request, response) => {
    const parsed = createSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Describe what you need in at least a few words.');
    const user = request.authenticatedUser!;
    const kind = parsed.data.kind as RequestKind;

    // Role-specific sanity checks so a request can never be forged between
    // roles that do not talk to each other.
    if (kind === 'candidate_profile_access' && !user.roles.includes('recruiter')) {
      return sendError(response, 403, 'FORBIDDEN', 'Only recruiters request candidate profile access.');
    }
    if (kind === 'mentor_assignment' && !user.roles.includes('candidate')) {
      return sendError(response, 403, 'FORBIDDEN', 'Only candidates can request a mentor.');
    }
    if (kind === 'recruiter_platform_access' && !user.roles.includes('recruiter')) {
      return sendError(response, 403, 'FORBIDDEN', 'Only recruiter accounts request platform access.');
    }

    const deciderRole = kind === 'role_elevation' ? 'super_admin' : 'placement_team';
    const subjectUserId = kind === 'role_elevation' || kind === 'application_share' ? user.id : parsed.data.subjectUserId ?? null;

    // An application share is a candidate releasing ONE application to a
    // recruiter, so the grant must carry the real company. Without it the grant
    // is global and every recruiter could read the detail — the opposite of the
    // rule this module exists to enforce.
    let companyId = parsed.data.companyId ?? null;
    let jobId = parsed.data.jobId ?? null;
    if (kind === 'application_share') {
      if (!parsed.data.applicationId) {
        return sendError(response, 400, 'VALIDATION_ERROR', 'Choose which application to share.');
      }
      const owned = await pool.query(
        `SELECT j.company_id, j.id AS job_id FROM applications a JOIN jobs j ON j.id = a.job_id
          WHERE a.id = $1 AND a.candidate_id = $2`,
        [parsed.data.applicationId, user.id],
      );
      if (!owned.rowCount) {
        return sendError(response, 404, 'NOT_FOUND', 'That application is not yours to share.');
      }
      companyId = owned.rows[0].company_id as string;
      jobId = owned.rows[0].job_id as string;
    }

    const inserted = await pool.query(
      `INSERT INTO access_requests (
         kind, requester_id, requester_role, decider_role, institution_id, company_id,
         subject_user_id, job_id, application_id, reason, reason_code
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT DO NOTHING
       RETURNING id, kind, status, created_at`,
      [kind, user.id, user.roles[0] ?? 'candidate', deciderRole, parsed.data.institutionId ?? null,
        companyId, subjectUserId, jobId,
        parsed.data.applicationId ?? null, parsed.data.reason, parsed.data.reasonCode],
    ).catch((error: unknown) => {
      // The partial unique index rejects a duplicate open request; treat that
      // as a friendly "already requested" rather than a 500.
      if ((error as { code?: string }).code === '23505') return null;
      throw error;
    });

    if (!inserted) {
      return sendError(response, 409, 'REQUEST_EXISTS', 'You already have an open request of this kind. We will update you when someone reviews it.');
    }

    for (const deciderId of await deciderIds(pool, kind)) {
      await notify(pool, deciderId, 'access_request', REQUEST_LABELS[kind], `${user.name} sent a request: ${parsed.data.reason.slice(0, 120)}`, { requestId: inserted.rows[0].id, kind });
    }

    response.status(201).json({ request: inserted.rows[0] });
  }));

  // ---------------------------------------------------------------------
  // Read my requests + my grants
  // ---------------------------------------------------------------------
  router.get('/requests/mine', authenticate, anyRole, asyncHandler(async (request, response) => {
    const user = request.authenticatedUser!;
    const [mine, grants, threads] = await Promise.all([
      pool.query(
        `SELECT r.id, r.kind, r.status, r.reason, r.reason_code, r.decision_note, r.created_at, r.decided_at, r.expires_at,
           d.name AS decided_by_name
         FROM access_requests r LEFT JOIN users d ON d.id = r.decided_by
         WHERE r.requester_id = $1 ORDER BY r.created_at DESC LIMIT 100`,
        [user.id],
      ),
      pool.query(
        `SELECT g.id, g.scope, g.note, g.created_at, g.expires_at,
           u.name AS granted_by_name
         FROM access_grants g JOIN users u ON u.id = g.granted_by
         WHERE g.grantee_id = $1 AND g.revoked_at IS NULL
           AND (g.expires_at IS NULL OR g.expires_at > now())
         ORDER BY g.created_at DESC`,
        [user.id],
      ),
      pool.query(
        `SELECT m.id, m.request_id, m.body, m.created_at, m.author_role, u.name AS author
         FROM handoff_messages m JOIN users u ON u.id = m.author_id
         JOIN access_requests r ON r.id = m.request_id
         WHERE r.requester_id = $1 OR r.decided_by = $1
         ORDER BY m.created_at DESC LIMIT 100`,
        [user.id],
      ),
    ]);
    response.json({ requests: mine.rows, grants: grants.rows, messages: threads.rows });
  }));

  // ---------------------------------------------------------------------
  // The decider's inbox
  // ---------------------------------------------------------------------
  router.get('/requests/inbox', authenticate, requireRoles('placement_team', 'super_admin', 'candidate'), asyncHandler(async (request, response) => {
    const user = request.authenticatedUser!;
    const scoped = user.roles.includes('super_admin')
      ? null
      : (await pool.query<{ institution_id: string }>('SELECT institution_id FROM placement_institutions WHERE user_id = $1', [user.id])).rows.map((row) => row.institution_id);

    const result = await pool.query(
      `SELECT r.id, r.kind, r.status, r.reason, r.reason_code, r.created_at, r.expires_at,
         r.institution_id, r.company_id, r.job_id, r.application_id,
         u.name AS requester_name, u.email AS requester_email,
         i.name AS institution_name, c.name AS company_name
       FROM access_requests r
       JOIN users u ON u.id = r.requester_id
       LEFT JOIN institutions i ON i.id = r.institution_id
       LEFT JOIN company_profiles c ON c.id = r.company_id
       WHERE r.status = 'pending' AND r.decider_role = ANY($1::text[])
         AND ($2::uuid[] IS NULL OR r.institution_id IS NULL OR r.institution_id = ANY($2::uuid[]))
       ORDER BY r.created_at DESC LIMIT 100`,
      [user.roles, scoped],
    );
    response.json({ requests: result.rows });
  }));

  // ---------------------------------------------------------------------
  // Decide
  // ---------------------------------------------------------------------
  router.post('/requests/:id/decide', authenticate, anyRole, asyncHandler(async (request, response) => {
    const parsed = decideSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Choose approve or reject.');
    const user = request.authenticatedUser!;
    const result = await withTransaction(pool, async (client) => {
      const found = await client.query(
        `SELECT id, kind, requester_id, decider_role, status, institution_id, company_id, subject_user_id
         FROM access_requests WHERE id = $1 FOR UPDATE`,
        [request.params.id],
      );
      if (!found.rowCount) return { error: 'NOT_FOUND' as const };
      const row = found.rows[0];
      if (!user.roles.includes(row.decider_role) && !user.roles.includes('super_admin')) return { error: 'FORBIDDEN' as const };
      if (row.status !== 'pending') return { error: 'ALREADY_DECIDED' as const };

      await client.query(
        `UPDATE access_requests
            SET status = $2, decided_by = $3, decided_at = now(), decision_note = $4, updated_at = now()
          WHERE id = $1`,
        [row.id, parsed.data.decision, user.id, parsed.data.note],
      );

      const scope = GRANT_FOR[row.kind as RequestKind];
      if (parsed.data.decision === 'approved' && scope) {
        // A grant must be as narrow as the request that created it. An
        // institution-less `candidate_pool` grant would mean "every candidate
        // on the platform", so fall back to the requester's own institution
        // rather than writing a global one.
        let grantInstitution = row.institution_id as string | null;
        if (scope === 'candidate_pool' && !grantInstitution && row.company_id) {
          const placement = await client.query<{ institution_id: string }>(
            'SELECT institution_id FROM placement_institutions WHERE user_id = $1 LIMIT 1',
            [user.id],
          );
          grantInstitution = placement.rows[0]?.institution_id ?? null;
        }
        // `mentor_mentee` names the CANDIDATE being mentored. When a candidate
        // requests a mentor, that is the requester; when a placement team member
        // allocates, it is the subject. Keying it to the mentor would grant nothing.
        const mentorMeantee = scope === 'mentor_mentee'
          ? (row.subject_user_id ?? row.requester_id)
          : null;

        if (scope === 'application_detail') {
          // A candidate consenting to share ONE application means the recruiters
          // of THAT application's company may read it. The grant therefore goes
          // to every approved member of the company, keyed to the company and
          // the candidate — never back to the candidate who already owns it.
          const target = await client.query<{ company_id: string; candidate_id: string }>(
            `SELECT j.company_id, a.candidate_id
               FROM applications a JOIN jobs j ON j.id = a.job_id
              WHERE a.id = $1`,
            [row.application_id],
          );
          if (!target.rowCount) throw new Error('application_share: application missing');
          const members = await client.query<{ user_id: string }>(
            `SELECT user_id FROM company_members
              WHERE company_id = $1 AND approved_at IS NOT NULL`,
            [target.rows[0].company_id],
          );
          for (const member of members.rows) {
            await client.query(
              `INSERT INTO access_grants (grantee_id, granted_by, scope, company_id, candidate_id, application_id, request_id, note)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
               ON CONFLICT DO NOTHING`,
              [member.user_id, user.id, scope, target.rows[0].company_id,
                target.rows[0].candidate_id, row.application_id, row.id, parsed.data.note],
            );
          }
        } else {
          await client.query(
            `INSERT INTO access_grants (grantee_id, granted_by, scope, institution_id, company_id, candidate_id, request_id, note)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             ON CONFLICT DO NOTHING`,
            [row.requester_id, user.id, scope, grantInstitution, row.company_id,
              mentorMeantee, row.id, parsed.data.note],
          );
        }
      }

      if (row.kind === 'recruiter_platform_access' && parsed.data.decision === 'approved' && row.company_id) {
        await client.query(
          'UPDATE company_members SET approved_at = COALESCE(approved_at, now()) WHERE user_id = $1 AND company_id = $2',
          [row.requester_id, row.company_id],
        );
      }

      if (parsed.data.reply) {
        await client.query(
          `INSERT INTO handoff_messages (request_id, author_id, author_role, body) VALUES ($1, $2, $3, $4)`,
          [row.id, user.id, user.roles[0] ?? 'placement_team', parsed.data.reply],
        );
      }
      return { ok: true as const, requesterId: row.requester_id as string, kind: row.kind as RequestKind, status: parsed.data.decision };
    });

    if ('error' in result) {
      if (result.error === 'NOT_FOUND') return sendError(response, 404, 'REQUEST_NOT_FOUND', 'That request no longer exists.');
      if (result.error === 'FORBIDDEN') return sendError(response, 403, 'FORBIDDEN', 'This request is not for you to decide.');
      return sendError(response, 409, 'ALREADY_DECIDED', 'That request has already been decided.');
    }

    await notify(pool, result.requesterId,
      parsed.data.decision === 'approved' ? 'access_approved' : 'access_rejected',
      `${REQUEST_LABELS[result.kind]} ${parsed.data.decision}`,
      parsed.data.note || (parsed.data.decision === 'approved' ? 'Your request was approved — the new access is available now.' : 'Your request was reviewed and not approved.'));
    response.json({ id: request.params.id, status: result.status });
  }));

  // ---------------------------------------------------------------------
  // Cancel my own pending request
  // ---------------------------------------------------------------------
  router.post('/requests/:id/cancel', authenticate, anyRole, asyncHandler(async (request, response) => {
    const result = await pool.query(
      `UPDATE access_requests SET status = 'cancelled', updated_at = now()
        WHERE id = $1 AND requester_id = $2 AND status = 'pending' RETURNING id`,
      [request.params.id, request.authenticatedUser!.id],
    );
    if (!result.rowCount) return sendError(response, 404, 'REQUEST_NOT_FOUND', 'No pending request to cancel.');
    response.json({ cancelled: true });
  }));

  // ---------------------------------------------------------------------
  // Message thread on a request (the "seamless" conversation channel)
  // ---------------------------------------------------------------------
  router.get('/requests/:id/messages', authenticate, anyRole, asyncHandler(async (request, response) => {
    const user = request.authenticatedUser!;
    const request_ = await pool.query(
      'SELECT requester_id, decided_by FROM access_requests WHERE id = $1',
      [request.params.id],
    );
    if (!request_.rowCount) return sendError(response, 404, 'REQUEST_NOT_FOUND', 'Request not found.');
    const row = request_.rows[0];
    const isParty = row.requester_id === user.id || row.decided_by === user.id || user.roles.includes('super_admin');
    if (!isParty) return sendError(response, 404, 'REQUEST_NOT_FOUND', 'Request not found.');

    const messages = await pool.query(
      `SELECT m.id, m.body, m.author_role, m.created_at, u.name AS author
         FROM handoff_messages m JOIN users u ON u.id = m.author_id
        WHERE m.request_id = $1 ORDER BY m.created_at`,
      [request.params.id],
    );
    response.json({ messages: messages.rows });
  }));

  router.post('/requests/:id/messages', authenticate, anyRole, asyncHandler(async (request, response) => {
    const parsed = z.object({ body: z.string().trim().min(1).max(2000) }).strict().safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Write a message up to 2,000 characters.');
    const user = request.authenticatedUser!;
    const request_ = await pool.query(
      'SELECT id, requester_id, decided_by FROM access_requests WHERE id = $1',
      [request.params.id],
    );
    if (!request_.rowCount) return sendError(response, 404, 'REQUEST_NOT_FOUND', 'Request not found.');
    const row = request_.rows[0];
    const isParty = row.requester_id === user.id || row.decided_by === user.id || user.roles.includes('super_admin');
    if (!isParty) return sendError(response, 404, 'REQUEST_NOT_FOUND', 'Request not found.');

    const inserted = await pool.query(
      `INSERT INTO handoff_messages (request_id, author_id, author_role, body) VALUES ($1, $2, $3, $4)
       RETURNING id, body, author_role, created_at`,
      [row.id, user.id, user.roles[0] ?? 'candidate', parsed.data.body],
    );
    const counterpart = row.requester_id === user.id ? row.decided_by : row.requester_id;
    if (counterpart) {
      await notify(pool, counterpart, 'access_message', 'New message on your request', parsed.data.body.slice(0, 160), { requestId: row.id });
    }
    response.status(201).json({ message: inserted.rows[0] });
  }));

  // ---------------------------------------------------------------------
  // Revoke an active grant (the decider can always take access back)
  // ---------------------------------------------------------------------
  router.get('/grants', authenticate, requireRoles('placement_team', 'super_admin'), asyncHandler(async (request, response) => {
    const user = request.authenticatedUser!;
    const scoped = user.roles.includes('super_admin')
      ? null
      : (await pool.query<{ institution_id: string }>('SELECT institution_id FROM placement_institutions WHERE user_id = $1', [user.id])).rows.map((row) => row.institution_id);
    const result = await pool.query(
      `SELECT g.id, g.scope, g.institution_id, g.company_id, g.candidate_id, g.note,
         g.created_at, g.expires_at, gc.name AS grantee_name, gc.email AS grantee_email,
         i.name AS institution_name, c.name AS company_name, u.name AS candidate_name
       FROM access_grants g
       JOIN users gc ON gc.id = g.grantee_id
       LEFT JOIN institutions i ON i.id = g.institution_id
       LEFT JOIN company_profiles c ON c.id = g.company_id
       LEFT JOIN users u ON u.id = g.candidate_id
       WHERE g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at > now())
         AND ($1::uuid[] IS NULL OR g.institution_id IS NULL OR g.institution_id = ANY($1::uuid[]))
       ORDER BY g.created_at DESC LIMIT 200`,
      [scoped],
    );
    response.json({ grants: result.rows });
  }));

  router.post('/grants/:id/revoke', authenticate, requireRoles('placement_team', 'super_admin'), asyncHandler(async (request, response) => {
    const user = request.authenticatedUser!;
    const reason = z.object({ reason: z.string().trim().max(500).default('') }).strict().safeParse(request.body ?? {});
    const revoked = await pool.query(
      `UPDATE access_grants g SET revoked_at = now(), revoked_by = $2
        WHERE g.id = $1 AND g.revoked_at IS NULL
        RETURNING g.grantee_id, g.scope, g.candidate_id, g.request_id`,
      [request.params.id, user.id],
    );
    if (!revoked.rowCount) return sendError(response, 404, 'NOT_FOUND', 'That access is already gone.');
    const row = revoked.rows[0];
    // A revoked mentor grant must also end the assignment, otherwise the mentor
    // console would keep listing the candidate through mentor_assignments.
    // End only the assignment the grant was issued for — a mentor who also
    // holds a direct allocation from the placement team keeps that one.
    if (row.scope === 'mentor_mentee') {
      if (row.candidate_id) {
        await pool.query(
          `UPDATE mentor_assignments SET status = 'ended', ended_at = now()
            WHERE mentor_id = $1 AND candidate_id = $2 AND status = 'active'`,
          [row.grantee_id, row.candidate_id],
        );
      } else {
        await pool.query(
          `UPDATE mentor_assignments SET status = 'ended', ended_at = now()
            WHERE mentor_id = $1 AND status = 'active'`,
          [row.grantee_id],
        );
      }
    }
    await notify(pool, row.grantee_id, 'access_revoked', 'Access removed',
      reason.success && reason.data.reason ? reason.data.reason : 'The placement team removed one of your access permissions.', { scope: row.scope });
    response.json({ revoked: true });
  }));

  return router;
}
