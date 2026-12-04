import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';
import { asyncHandler, sendError } from '../http.js';
import { buildQuestionSet, DSA_BANK, FIELD_BANK, BEHAVIORAL_BANK, SITUATIONAL_BANK } from '../interviews/bank.js';

const levelSchema = z.coerce.number().int().min(1).max(5);

const previewSchema = z.object({
  roleId: z.string().uuid().optional(),
  roleName: z.string().trim().max(160).optional(),
  industry: z.string().trim().max(120).nullable().optional(),
  maxLevel: levelSchema.default(3),
  count: z.coerce.number().int().min(4).max(20).default(6),
  includeDsa: z.boolean().optional(),
  includeBehavioral: z.boolean().default(true),
  includeSituational: z.boolean().default(false),
  skills: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
});

/**
 * Read-only window onto the interview question bank.
 *
 * The candidate UI calls `/preview` so the setup screen can show *what kind of
 * questions* a level and role will produce before the session starts (and so
 * "level based questions" is visible, not hidden behind a start button).
 */
export function createQuestionBankRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const anyRole = requireRoles('candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin');

  router.get('/topics', authenticate, anyRole, asyncHandler(async (_request, response) => {
    const topics = new Map<string, { topic: string; kind: string; levels: number[]; count: number }>();
    const collect = (pool_: Array<{ topic: string; kind: string; level: number }>) => {
      for (const item of pool_) {
        const existing = topics.get(item.topic);
        if (existing) {
          existing.count += 1;
          if (!existing.levels.includes(item.level)) existing.levels.push(item.level);
        } else {
          topics.set(item.topic, { topic: item.topic, kind: item.kind, levels: [item.level], count: 1 });
        }
      }
    };
    collect([...DSA_BANK, ...BEHAVIORAL_BANK, ...SITUATIONAL_BANK]);
    for (const bank of Object.values(FIELD_BANK)) collect(bank);
    response.json({
      topics: [...topics.values()].map((item) => ({ ...item, levels: item.levels.sort() })),
      fields: Object.keys(FIELD_BANK),
      dsaCount: DSA_BANK.length,
    });
  }));

  router.get('/preview', authenticate, anyRole, asyncHandler(async (request, response) => {
    const parsed = previewSchema.safeParse({
      ...request.query,
      includeDsa: request.query.includeDsa === undefined ? undefined : request.query.includeDsa === 'true',
      includeBehavioral: request.query.includeBehavioral === undefined ? true : request.query.includeBehavioral === 'true',
      includeSituational: request.query.includeSituational === 'true',
    });
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Choose a valid role and level between 1 and 5.');

    let roleName = parsed.data.roleName ?? '';
    let industry = parsed.data.industry ?? null;
    let skills = parsed.data.skills;
    if (parsed.data.roleId) {
      const role = await pool.query(
        `SELECT rc.name, rc.industry,
          COALESCE(array_agg(s.name ORDER BY rsk.must_have DESC, rsk.weight DESC) FILTER (WHERE s.id IS NOT NULL), '{}') AS skills
         FROM role_catalog rc
         LEFT JOIN role_skill_weights rsk ON rsk.role_id = rc.id
         LEFT JOIN skills s ON s.id = rsk.skill_id
         WHERE rc.id = $1 GROUP BY rc.id`,
        [parsed.data.roleId],
      );
      if (!role.rowCount) return sendError(response, 404, 'ROLE_NOT_FOUND', 'The selected role does not exist.');
      roleName = role.rows[0].name;
      industry = role.rows[0].industry;
      skills = (role.rows[0].skills as string[]).slice(0, 5);
    }
    if (!roleName) return sendError(response, 400, 'VALIDATION_ERROR', 'Choose a role to preview its questions.');

    const questions = buildQuestionSet({
      roleName,
      industry,
      skills,
      maxLevel: parsed.data.maxLevel as 1 | 2 | 3 | 4 | 5,
      count: parsed.data.count,
      includeDsa: parsed.data.includeDsa,
      includeBehavioral: parsed.data.includeBehavioral,
      includeSituational: parsed.data.includeSituational,
    });
    response.json({
      role: { name: roleName, industry },
      maxLevel: parsed.data.maxLevel,
      questions: questions.map((item) => ({ level: item.level, kind: item.kind, topic: item.topic, skill: item.skill, question: item.question })),
    });
  }));

  return router;
}
