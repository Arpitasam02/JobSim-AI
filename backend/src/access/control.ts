import type { Pool } from 'pg';

/**
 * Access control primitives for the request-and-grant model.
 *
 * Rule of the platform: holding a *role* only opens that role's own workspace.
 * Seeing another role's data (a candidate's profile, an application, a mentee)
 * additionally requires an active row in `access_grants`. There is no fallback
 * path that reads data "because the user is an admin-ish role" — a missing grant
 * is treated as "not visible", never as "visible by default".
 */

export type GrantScope =
  | 'candidate_pool'
  | 'application_detail'
  | 'candidate_contact'
  | 'mentor_mentee'
  | 'placement_thread'
  | 'platform_recruiter';

export type Visibility = {
  /** Recruiter may read the candidate pool of this institution. */
  poolInstitutions: string[];
  /** Recruiter may read full application detail for these companies only. */
  detailCompanies: string[];
  /** Recruiter has platform access at all (approval granted). */
  platformApproved: boolean;
  /** Recruiter may message the placement team. */
  mayContactPlacement: boolean;
};

/** All non-revoked, non-expired grants for a user. */
export async function activeGrants(pool: Pool, userId: string) {
  const result = await pool.query<{
    id: string; scope: GrantScope; institution_id: string | null; company_id: string | null;
    candidate_id: string | null; expires_at: string | null; note: string;
  }>(
    `SELECT id, scope, institution_id, company_id, candidate_id, expires_at, note
       FROM access_grants
      WHERE grantee_id = $1 AND revoked_at IS NULL
        AND (expires_at IS NULL OR expires_at > now())`,
    [userId],
  );
  return result.rows;
}

/** Scope-only helper used by routers to gate a single request cheaply. */
export async function hasGrant(
  pool: Pool,
  userId: string,
  scope: GrantScope,
  target: { institutionId?: string | null; companyId?: string | null; candidateId?: string | null } = {},
): Promise<boolean> {
  const grants = await activeGrants(pool, userId);
  return grants.some((grant) => grant.scope === scope
    && (!target.institutionId || !grant.institution_id || grant.institution_id === target.institutionId)
    && (!target.companyId || !grant.company_id || grant.company_id === target.companyId)
    && (!target.candidateId || grant.candidate_id === null || grant.candidate_id === target.candidateId));
}

export async function recruiterVisibility(pool: Pool, userId: string): Promise<Visibility> {
  const grants = await activeGrants(pool, userId);
  const platformApproved = grants.some((grant) => grant.scope === 'platform_recruiter')
    || Boolean((await pool.query(
      `SELECT 1 FROM company_members WHERE user_id = $1 AND approved_at IS NOT NULL LIMIT 1`,
      [userId],
    )).rowCount);
  return {
    poolInstitutions: [...new Set(grants.filter((g) => g.scope === 'candidate_pool' && g.institution_id).map((g) => g.institution_id as string))],
    detailCompanies: [...new Set(grants.filter((g) => g.scope === 'application_detail' && g.company_id).map((g) => g.company_id as string))],
    platformApproved,
    mayContactPlacement: grants.some((grant) => grant.scope === 'placement_thread') || platformApproved,
  };
}

/**
 * Institutions whose candidates a mentor may see. A mentor only ever sees
 * candidates they are explicitly assigned in `mentor_assignments`.
 */
export async function mentorMentees(pool: Pool, mentorId: string): Promise<string[]> {
  const result = await pool.query<{ candidate_id: string }>(
    `SELECT candidate_id FROM mentor_assignments WHERE mentor_id = $1 AND status = 'active'`,
    [mentorId],
  );
  return result.rows.map((row) => row.candidate_id);
}

/** A mentor may only act on an assigned candidate; anything else is "not found". */
export async function assertMentee(pool: Pool, mentorId: string, candidateId: string): Promise<boolean> {
  const result = await pool.query(
    `SELECT 1 FROM mentor_assignments WHERE mentor_id = $1 AND candidate_id = $2 AND status = 'active'`,
    [mentorId, candidateId],
  );
  return Boolean(result.rowCount);
}

/** Institutions a placement-team member administers. */
export async function placementInstitutions(pool: Pool, placementId: string): Promise<string[]> {
  const result = await pool.query<{ institution_id: string }>(
    'SELECT institution_id FROM placement_institutions WHERE user_id = $1',
    [placementId],
  );
  return result.rows.map((row) => row.institution_id);
}

export type RequestKind =
  | 'mentor_assignment'
  | 'placement_contact'
  | 'recruiter_platform_access'
  | 'candidate_profile_access'
  | 'application_share'
  | 'role_elevation';

/** Who is allowed to decide each kind of request. */
export const DECIDERS: Record<RequestKind, Array<'placement_team' | 'super_admin' | 'recruiter' | 'candidate'>> = {
  mentor_assignment: ['placement_team', 'super_admin'],
  placement_contact: ['placement_team', 'super_admin'],
  recruiter_platform_access: ['super_admin', 'placement_team'],
  candidate_profile_access: ['placement_team', 'super_admin'],
  application_share: ['candidate', 'placement_team'],
  role_elevation: ['super_admin'],
};

/** The grant a request creates when approved. */
export const GRANT_FOR: Record<RequestKind, GrantScope | null> = {
  mentor_assignment: 'mentor_mentee',
  placement_contact: 'placement_thread',
  recruiter_platform_access: 'platform_recruiter',
  candidate_profile_access: 'candidate_pool',
  application_share: 'application_detail',
  role_elevation: null,
};

export const REQUEST_LABELS: Record<RequestKind, string> = {
  mentor_assignment: 'Mentor assignment',
  placement_contact: 'Contact the placement team',
  recruiter_platform_access: 'Recruiter platform access',
  candidate_profile_access: 'Candidate profile access',
  application_share: 'Share an application',
  role_elevation: 'Extra role',
};

export async function notify(pool: Pool, userId: string, type: string, title: string, body: string, payload: Record<string, unknown> = {}) {
  await pool.query(
    `INSERT INTO notifications (user_id, notification_type, title, body, payload)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [userId, type, title, body, JSON.stringify(payload)],
  ).catch(() => { });
}

/** Every staff member who can decide this kind of request. */
export async function deciderIds(pool: Pool, kind: RequestKind): Promise<string[]> {
  const roles = DECIDERS[kind];
  const result = await pool.query<{ id: string }>(
    `SELECT DISTINCT u.id FROM users u
       JOIN user_roles ur ON ur.user_id = u.id
       JOIN roles r ON r.id = ur.role_id
      WHERE r.slug = ANY($1::text[]) AND u.deleted_at IS NULL AND u.suspended_at IS NULL`,
    [roles],
  );
  return result.rows.map((row) => row.id);
}
