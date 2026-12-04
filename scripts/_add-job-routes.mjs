import { readFileSync, writeFileSync } from 'node:fs';

// The candidate job explorer calls two endpoints the router never defined:
//   GET /api/v1/jobs/applications/mine  -> the candidate's own applications
//   GET /api/v1/jobs/companies          -> hiring companies (read-only, candidates)
// The existing /companies route is recruiter-only, so candidates got a 404.
const file = 'backend/src/jobs/routes.ts';
let text = readFileSync(file, 'utf8');

const anchor = `export function createCandidateJobsRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const candidateOnly = requireRoles('candidate');
`;

const additions = `  // The candidate's own applications (My applications tab). Declared before
  // '/:id' so the literal path is not swallowed by the parameter route.
  router.get('/applications/mine', authenticate, candidateOnly, asyncHandler(async (request, response, next) => {
    try {
      const result = await pool.query(
        \`SELECT a.id, a.status, a.applied_at, a.cover_note,
                j.id AS job_id, j.title, j.location, j.package_min, j.package_max,
                cp.name AS company, j.status AS job_status
           FROM applications a
           JOIN jobs j ON j.id = a.job_id
           JOIN company_profiles cp ON cp.id = j.company_id
          WHERE a.candidate_id = $1
          ORDER BY a.applied_at DESC\`,
        [request.authenticatedUser!.id],
      );
      response.json({ applications: result.rows });
    } catch (error) { next(error); }
  }));

  // Companies that currently have at least one open job. Read-only for
  // candidates; the recruiter-only /companies endpoint stays separate.
  router.get('/companies', authenticate, asyncHandler(async (_request, response, next) => {
    try {
      const result = await pool.query(
        \`SELECT cp.id, cp.name, cp.industry,
                count(j.id) FILTER (WHERE j.status = 'open')::int AS open_jobs
           FROM company_profiles cp
           LEFT JOIN jobs j ON j.company_id = cp.id
          GROUP BY cp.id, cp.name, cp.industry
          HAVING count(j.id) FILTER (WHERE j.status = 'open') > 0
          ORDER BY cp.name\`,
      );
      response.json({ companies: result.rows });
    } catch (error) { next(error); }
  }));

`;

if (!text.includes(anchor)) {
  console.log('anchor not found — aborting');
  process.exit(1);
}
text = text.replace(anchor, anchor + additions);
writeFileSync(file, text, 'utf8');
console.log('candidate job endpoints added');
