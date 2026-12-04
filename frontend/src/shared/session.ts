import { useCallback, useEffect, useState } from 'react';

/**
 * Session + preferences store (request #1 and #12).
 *
 * Login persistence
 * -----------------
 * The old flow forgot the user immediately: every reload showed an empty form.
 * Now we persist:
 *   - `placeprep_saved_login` — email + display name + role, never a password,
 *   - `placeprep_has_session` — a hint that an HttpOnly refresh cookie may exist,
 *   - `placeprep_font_scale` — the accessibility font preference.
 *
 * On boot we call /auth/refresh. If the cookie is still valid the session is
 * restored silently, so a returning user only types a password when the
 * refresh window (24h, or 30 days with "keep me signed in") has actually ended.
 */

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  roles?: string[];
};

export type SavedLogin = {
  email: string;
  name?: string;
  role?: string;
  lastUsedAt: string;
};

const SAVED_LOGIN_KEY = 'placeprep_saved_login';
const SESSION_HINT_KEY = 'placeprep_has_session';
const FONT_SCALE_KEY = 'placeprep_font_scale';

export function readSavedLogin(): SavedLogin | null {
  try {
    const raw = localStorage.getItem(SAVED_LOGIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SavedLogin;
    return parsed && typeof parsed.email === 'string' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveLogin(user: SessionUser) {
  try {
    const roles = user.roles ?? [];
    localStorage.setItem(SAVED_LOGIN_KEY, JSON.stringify({
      email: user.email,
      name: user.name,
      role: roles[0],
      lastUsedAt: new Date().toISOString(),
    } satisfies SavedLogin));
    localStorage.setItem('placeprep_last_email', user.email);
    localStorage.setItem(SESSION_HINT_KEY, 'true');
  } catch {
    // Storage can be disabled (private mode); the session still works.
  }
}

export function saveLoginEmail(email: string) {
  try {
    const existing = readSavedLogin();
    localStorage.setItem(SAVED_LOGIN_KEY, JSON.stringify({
      email,
      name: existing?.name,
      role: existing?.role,
      lastUsedAt: new Date().toISOString(),
    } satisfies SavedLogin));
    localStorage.setItem('placeprep_last_email', email);
  } catch {
    /* ignore */
  }
}

export function clearSessionHint() {
  try {
    localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    /* ignore */
  }
}

export function hasSessionHint() {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === 'true';
  } catch {
    return false;
  }
}

export function readFontScale(): number {
  try {
    const value = Number(localStorage.getItem(FONT_SCALE_KEY));
    return Number.isFinite(value) && value >= 14 && value <= 22 ? value : 17;
  } catch {
    return 17;
  }
}

export function applyFontScale(px: number) {
  document.documentElement.style.setProperty('--app-font-scale', `${px}px`);
  document.documentElement.style.fontSize = `${px}px`;
  try {
    localStorage.setItem(FONT_SCALE_KEY, String(px));
  } catch {
    /* ignore */
  }
}

export function useFontScale() {
  const [scale, setScale] = useState(readFontScale);
  useEffect(() => { applyFontScale(scale); }, [scale]);
  const adjust = useCallback((delta: number) => {
    setScale((current) => Math.min(22, Math.max(14, current + delta)));
  }, []);
  const reset = useCallback(() => setScale(17), []);
  return { scale, adjust, reset };
}

/** Which console a user lands in when they hold more than one role. */
const ROLE_PRIORITY = ['super_admin', 'placement_team', 'mentor', 'recruiter', 'candidate'];

export function primaryRole(roles: string[] | undefined): string {
  if (!roles?.length) return 'candidate';
  return ROLE_PRIORITY.find((role) => roles.includes(role)) ?? roles[0];
}
