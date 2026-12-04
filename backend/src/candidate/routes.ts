import { createRoleRouter } from '../roles/routes.js';

/**
 * Candidate space namespace: `/api/v1/candidate/*`.
 *
 * The candidate console keeps its existing endpoints under `/me`, `/resumes`,
 * `/tests`, `/interviews`, `/jobs`, `/engagement` and `/assistant` (so nothing
 * breaks), and the personal endpoints are also reachable here under a role-named
 * prefix:
 *
 *   /api/v1/candidate/me/*  ->  same handlers as /api/v1/me/*
 *
 * Everything still goes through the same `requireRoles('candidate')` guard, so
 * the alias cannot widen access.
 */
type Pool = Parameters<typeof createRoleRouter>[0];

export function createCandidateSpaceRouter(pool: Pool, accessSecret: string) {
  // createRoleRouter already declares its own /me/... paths, so mount it at the
  // root of this namespace; mounting it under '/me' produced /candidate/me/me/...
  // and every alias request fell through to the 404 handler.
  return createRoleRouter(pool, accessSecret);
}
