import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

dotenv.config({ path: path.resolve(fileURLToPath(new URL('../.env', import.meta.url))) });

if (!process.env.DATABASE_URL?.trim()) {
  throw new Error('DATABASE_URL is required. Set it in backend/.env before starting the API.');
}

const environmentSchema = z.object({
  API_PORT: z.coerce.number().int().positive().default(4000),
  DB_POOL_MAX: z.coerce.number().int().positive().optional(),
  DB_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().url().optional(),
  AI_SERVICE_URL: z.string().url().default('http://localhost:8000'),
  JWT_ACCESS_SECRET: z.string().min(32).default('local-access-secret-change-before-deploying-01'),
  FRONTEND_URL: z.string().url().default('http://localhost:5173'),

  // Resume files: 'database' (default) keeps the bytes in Postgres so they
  // survive a redeploy on an ephemeral host; 'disk' writes uploads/resumes.
  RESUME_STORAGE: z.enum(['database', 'disk']).default('database'),

  // Malware scanning. Unset CLAMAV_HOST means "scanning not configured". In
  // production that used to fail every upload closed with a 503; now the
  // operator chooses explicitly. See files/malware.ts.
  CLAMAV_HOST: z.string().trim().optional(),
  CLAMAV_PORT: z.coerce.number().int().positive().default(3310),
  REQUIRE_MALWARE_SCAN: z.enum(['true', 'false']).default('false'),

  // Transactional email. With no provider configured the API runs in
  // "no-email" mode: signup returns a verification link in the response and
  // allows an unverified first sign-in, so a new account is never locked out.
  RESEND_API_KEY: z.string().trim().optional(),
  MAIL_FROM: z.string().trim().optional(),

  // Groq (Grok) AI API key for generative features
  GROQ_API_KEY: z.string().trim().optional(),
});

export const environment = environmentSchema.parse(process.env);

if (environment.REDIS_URL) {
  console.info('Redis configured: cache, rate-limit, and queue features are enabled.');
} else {
  console.warn('REDIS_URL is not set. Redis-backed cache, rate-limit, and queue features are disabled; the app will continue without them.');
}

if (environment.NODE_ENV === 'production' && environment.JWT_ACCESS_SECRET.startsWith('local-')) {
  throw new Error('JWT_ACCESS_SECRET must be set to a secure production value.');
}

/**
 * Email is "configured" only when both a provider key and a sender exist.
 * Every caller checks this instead of testing NODE_ENV, so a production deploy
 * without mail behaves like development rather than silently locking users out.
 */
export const mailConfigured = Boolean(environment.RESEND_API_KEY && environment.MAIL_FROM);

if (environment.NODE_ENV === 'production' && !mailConfigured) {
  console.warn(
    'RESEND_API_KEY/MAIL_FROM are not set: signup returns the verification link in the API response and password reset cannot deliver mail. Set both to enable email.',
  );
}

if (environment.REQUIRE_MALWARE_SCAN === 'true' && !environment.CLAMAV_HOST) {
  throw new Error('REQUIRE_MALWARE_SCAN=true needs CLAMAV_HOST. Unset REQUIRE_MALWARE_SCAN to run uploads without a scanner.');
}