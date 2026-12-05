import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolClient } from 'pg';
import { environment } from '../config.js';

/**
 * Where an uploaded resume's bytes live.
 *
 * 'database' (default) — the bytes are a bytea column on resume_versions, so
 * they survive a redeploy on a host with an ephemeral filesystem (Render free
 * tier, Cloud Run, any rebuilt container). No paid disk, no bucket.
 *
 * 'disk' — the original behaviour: uploads/resumes/<key> on the container.
 * Fine for local development and for a host with a mounted persistent disk.
 *
 * Only the bytes move; parsed_data (what the UI reads) is always in Postgres.
 */

export type ResumeStorageMode = 'database' | 'disk';

export function resumeStorageMode(): ResumeStorageMode {
  return environment.RESUME_STORAGE;
}

export function resumeFilePath(storageKey: string): string {
  return path.join(path.resolve(process.cwd(), 'uploads', 'resumes'), path.basename(storageKey));
}

/**
 * Persist the file. For 'database' this is a plain UPDATE inside the caller's
 * transaction, so a failed insert rolls the bytes back with the row.
 */
export async function saveResumeFile(
  client: PoolClient,
  versionId: string,
  storageKey: string,
  bytes: Buffer,
): Promise<void> {
  if (resumeStorageMode() === 'disk') {
    const filePath = resumeFilePath(storageKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, bytes, { flag: 'wx', mode: 0o600 });
    return;
  }
  await client.query(
    'UPDATE resume_versions SET file_bytes = $2, file_stored_at = now() WHERE id = $1',
    [versionId, bytes],
  );
}

/** Best-effort cleanup; never throws, so it cannot mask the real error. */
export async function deleteResumeFile(
  client: PoolClient | null,
  storageKey: string,
  versionId?: string,
): Promise<void> {
  if (resumeStorageMode() === 'disk') {
    await rm(resumeFilePath(storageKey), { force: true }).catch(() => { });
    return;
  }
  if (!client) return;
  const sql = versionId
    ? 'UPDATE resume_versions SET file_bytes = NULL, file_stored_at = NULL WHERE id = $1'
    : 'UPDATE resume_versions SET file_bytes = NULL, file_stored_at = NULL WHERE storage_key = $1';
  await client.query(sql, [versionId ?? storageKey]).catch(() => { });
}
