import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';
import { asyncHandler, sendError } from '../http.js';
import { ENGAGEMENT_LABELS, ENGAGEMENT_POINTS, STREAK_MILESTONES, readDailyGoal, readStreak, readXp, recordEngagement } from './engine.js';

const logSchema = z.object({
  action: z.enum(Object.keys(ENGAGEMENT_POINTS) as [keyof typeof ENGAGEMENT_POINTS, ...Array<keyof typeof ENGAGEMENT_POINTS>]),
  detail: z.string().trim().max(160).optional(),
  metadata: z.record(z.unknown()).optional(),
});

/**
 * /api/v1/engagement
 *
 * One snapshot endpoint powers the streak card, the daily-goal ring, the XP
 * counter and the celebration banner, so the dashboard makes a single request
 * instead of four.
 */
export function createEngagementRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const anyRole = requireRoles('candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin');
  const candidateOnly = requireRoles('candidate');

  router.get('/summary', authenticate, anyRole, asyncHandler(async (request, response) => {
    const userId = request.authenticatedUser!.id;
    const [streak, goal, xp] = await Promise.all([readStreak(pool, userId), readDailyGoal(pool, userId), readXp(pool, userId)]);
    const nextMilestone = STREAK_MILESTONES.find((milestone) => milestone > streak.currentStreak) ?? null;
    response.json({
      streak,
      goal,
      xp,
      nextMilestone,
      milestones: STREAK_MILESTONES,
      pointsTable: Object.entries(ENGAGEMENT_POINTS).map(([action, points]) => ({
        action,
        label: ENGAGEMENT_LABELS[action as keyof typeof ENGAGEMENT_LABELS],
        points,
      })),
    });
  }));

  router.post('/log', authenticate, candidateOnly, asyncHandler(async (request, response) => {
    const parsed = logSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Choose a valid activity to log.');
    const result = await recordEngagement(pool, request.authenticatedUser!.id, parsed.data.action as keyof typeof ENGAGEMENT_POINTS, {
      detail: parsed.data.detail,
      metadata: parsed.data.metadata,
    });
    response.status(201).json(result);
  }));

  return router;
}
