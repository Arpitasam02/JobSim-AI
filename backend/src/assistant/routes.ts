import { Router } from 'express';
import type { Pool } from 'pg';
import { z } from 'zod';
import { requireAuthentication, requireRoles } from '../auth/middleware.js';
import { asyncHandler, sendError } from '../http.js';
import { answerLocally, loadAssistantContext } from './context.js';

const chatSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string().max(2000),
  })).max(20).default([]),
});

/**
 * /api/v1/assistant — the in-app AI assistant.
 *
 * `POST /chat` answers using the signed-in user's real context and stores the
 * exchange so the conversation survives a page reload. `GET /history` restores
 * the last N turns.
 */
export function createAssistantRouter(pool: Pool, accessSecret: string) {
  const router = Router();
  const authenticate = requireAuthentication(pool, accessSecret);
  const anyRole = requireRoles('candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin');

  router.get('/history', authenticate, anyRole, asyncHandler(async (request, response) => {
    const result = await pool.query(
      `SELECT role, content, created_at FROM assistant_messages
       WHERE user_id = $1 ORDER BY created_at DESC LIMIT 40`,
      [request.authenticatedUser!.id],
    );
    response.json({ messages: result.rows.reverse() });
  }));

  router.post('/chat', authenticate, anyRole, asyncHandler(async (request, response) => {
    const parsed = chatSchema.safeParse(request.body);
    if (!parsed.success) return sendError(response, 400, 'VALIDATION_ERROR', 'Type a question up to 2,000 characters.');

    const user = request.authenticatedUser!;
    const context = await loadAssistantContext(pool, user.id, user.name, user.roles);
    const reply = answerLocally(parsed.data.message, context);

    await pool.query(
      `INSERT INTO assistant_messages (user_id, role, content, context) VALUES
        ($1, 'user', $2, '{}'::jsonb),
        ($1, 'assistant', $3, $4)`,
      [user.id, parsed.data.message, reply.answer, JSON.stringify({ intent: reply.intent, bullets: reply.bullets })],
    ).catch(() => {
      // Conversation history is a convenience; never fail the answer.
    });

    response.json({ ...reply, context: { resumeHealth: context.resumeHealth, streak: context.streak, todayPoints: context.todayPoints } });
  }));

  router.delete('/history', authenticate, anyRole, asyncHandler(async (request, response) => {
    await pool.query('DELETE FROM assistant_messages WHERE user_id = $1', [request.authenticatedUser!.id]);
    response.status(204).end();
  }));

  return router;
}
