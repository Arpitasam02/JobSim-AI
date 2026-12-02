/**
 * Shared fetch helper for the role workspaces.
 *
 * Every call carries the access token, parses the platform's consistent
 * `{ code, message, details, requestId }` error envelope, and throws an Error
 * with the server's message so components can show a real reason on failure.
 */
export async function apiRequest<T = Record<string, unknown>>(
  path: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const text = await response.text();
  let body: unknown = {};
  if (text.trim()) {
    try {
      body = JSON.parse(text);
    } catch {
      throw new Error('The server returned an invalid response. Please try again.');
    }
  }
  if (!response.ok) {
    const message = (body as { message?: string })?.message;
    throw new Error(message ?? `Request failed (${response.status}).`);
  }
  return body as T;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

export function titleCase(value: string): string {
  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}
