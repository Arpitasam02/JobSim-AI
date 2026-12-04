/**
 * Shared API client.
 *
 * Every request goes through `api()` so:
 *   - the bearer token is attached once, not in each component,
 *   - the platform's `{ code, message, requestId }` envelope becomes a typed
 *     error with the server's real message (no more "unexpected error"),
 *   - a 401 asks the app to refresh the session instead of silently failing.
 */

export class ApiError extends Error {
  status: number;
  code: string;
  requestId?: string;
  constructor(status: number, code: string, message: string, requestId?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

let accessToken: string | null = null;
let onUnauthorized: (() => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

type RequestOptions = Omit<RequestInit, 'body'> & { body?: unknown };

export async function api<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { body, headers, ...rest } = options;
  const isFormData = body instanceof FormData || body instanceof Blob;
  let response: Response;
  try {
    response = await fetch(path, {
      ...rest,
      credentials: 'include',
      headers: {
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        ...(body !== undefined && !isFormData ? { 'Content-Type': 'application/json' } : {}),
        ...(headers ?? {}),
      },
      body: body === undefined ? undefined : isFormData ? (body as BodyInit) : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'NETWORK', 'We could not reach the PlacePrep API. Check that the server is running and try again.');
  }

  if (response.status === 401) {
    onUnauthorized?.();
  }

  const text = await response.text();
  let payload: unknown = null;
  if (text.trim()) {
    try {
      payload = JSON.parse(text);
    } catch {
      if (response.ok) return text as unknown as T;
      throw new ApiError(response.status, 'INVALID_RESPONSE', 'The server returned an unreadable response. Please try again.');
    }
  }

  if (!response.ok) {
    const envelope = (payload ?? {}) as { code?: string; message?: string; requestId?: string };
    throw new ApiError(
      response.status,
      envelope.code ?? 'REQUEST_FAILED',
      envelope.message ?? `The request could not be completed (${response.status}).`,
      envelope.requestId,
    );
  }
  return payload as T;
}

/** Human-readable failure text for rendering inside a component. */
export function describeError(cause: unknown, fallback = 'Something went wrong.'): string {
  if (cause instanceof ApiError) {
    if (cause.status === 0) return cause.message;
    return cause.requestId ? `${cause.message} (Request ${cause.requestId.slice(0, 8)})` : cause.message;
  }
  if (cause instanceof Error) return cause.message || fallback;
  return fallback;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return '—';
  const diff = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDate(value);
}

export function titleCase(value: string): string {
  return value.replace(/[_-]/g, ' ').replace(/\b\w/g, (character) => character.toUpperCase());
}

export function formatCurrency(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value >= 10_000_000) return `₹${(value / 10_000_000).toFixed(1)} Cr`;
  if (value >= 100_000) return `₹${(value / 100_000).toFixed(1)} LPA`;
  return `₹${value.toLocaleString('en-IN')}`;
}
