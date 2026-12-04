import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Shared HTTP helpers for every router.
 *
 * The original routers each re-declared `sendError` / `asyncHandler`, and a few
 * leaked database connections because `pool.connect()` was not paired with a
 * `finally`. The helpers here are the single source of truth.
 */

export type ErrorPayload = {
  code: string;
  message: string;
  details: unknown;
  requestId: string | undefined;
};

export function sendError(response: Response, status: number, code: string, message: string, details: unknown = null) {
  response.status(status).json({ code, message, details, requestId: response.req.requestId });
}

export function asyncHandler(handler: RequestHandler): RequestHandler {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

/**
 * Translate a database / domain error into an HTTP status and a human message.
 *
 * Why this exists: `app.ts` used to answer every thrown error with
 * `500 INTERNAL_ERROR / An unexpected error occurred.`. A bad UUID in a query
 * string (`22P02`) is a *client* mistake, not a server failure, so the generic
 * banner was misleading and made the "unexpected error" reports impossible to
 * debug. Classifying here lets routers stay short and keeps the response
 * envelope consistent.
 */
export function classifyError(error: unknown): { status: number; code: string; message: string } {
  const candidate = error as { code?: unknown; message?: unknown; status?: unknown; name?: unknown } | null;
  const sqlState = typeof candidate?.code === 'string' ? candidate.code : '';
  const rawMessage = typeof candidate?.message === 'string' ? candidate.message : '';

  // Postgres SQLSTATE classes
  if (sqlState === '22P02' || sqlState === '22007' || sqlState === '22003' || sqlState === '22001') {
    return { status: 400, code: 'INVALID_VALUE', message: 'One of the values in the request has the wrong format.' };
  }
  if (sqlState === '23505') {
    return { status: 409, code: 'CONFLICT', message: 'This record already exists.' };
  }
  if (sqlState === '23503') {
    return { status: 409, code: 'REFERENCE_ERROR', message: 'A related record is missing or still in use.' };
  }
  if (sqlState === '23514') {
    return { status: 400, code: 'CONSTRAINT_VIOLATION', message: 'One of the values breaks a required rule.' };
  }
  if (sqlState === '42P01' || sqlState === '42703') {
    return {
      status: 503,
      code: 'SCHEMA_OUT_OF_DATE',
      message: 'This feature needs a database migration. Run `npm run db:migrate` and try again.',
    };
  }
  if (sqlState === '42501') {
    return { status: 403, code: 'FORBIDDEN', message: 'The database rejected this operation.' };
  }
  if (sqlState === '57P01' || sqlState === '08006' || sqlState === '08001') {
    return { status: 503, code: 'DATABASE_UNAVAILABLE', message: 'The database is temporarily unavailable. Try again in a moment.' };
  }
  if (typeof candidate?.status === 'number' && candidate.status >= 400 && candidate.status < 600) {
    return { status: candidate.status, code: 'REQUEST_FAILED', message: rawMessage || 'The request could not be completed.' };
  }
  if (candidate?.name === 'AbortError' || candidate?.name === 'TimeoutError') {
    return { status: 504, code: 'UPSTREAM_TIMEOUT', message: 'A dependent service took too long to respond. Try again.' };
  }
  return { status: 500, code: 'INTERNAL_ERROR', message: 'An unexpected error occurred.' };
}

/**
 * Ensure a pooled client is always returned. `pg`'s `client.release()` must run
 * even when the handler throws, otherwise a burst of failures exhausts the pool
 * and every later request times out — which is what produced the wave of
 * "unexpected error" reports after one bad request.
 */
export async function withTransaction<T>(
  pool: { connect: () => Promise<import('pg').PoolClient> },
  work: (client: import('pg').PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export function requestUserId(request: Request): string {
  return request.authenticatedUser!.id;
}

export function toNumber(value: unknown, fallback = 0): number {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export type { NextFunction };
