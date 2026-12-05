import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { SessionUser } from './shared/session';
import { setAccessToken, setUnauthorizedHandler } from './shared/client';
import { DEFAULT_SPACE, PUBLIC_SPACES, ROLE_SPACES, spaceForRole } from './shared/roles';
import { SpaceLayout } from './shared/guards';
import LandingPage from './auth/LandingPage';
import AuthPage from './auth/AuthPage';
import NotFound from './shared/NotFound';
import CandidateConsole from './candidate/CandidateConsole';
import RecruiterConsole from './recruiter/RecruiterConsole';
import PlacementConsole from './placement/PlacementConsole';
import MentorConsole from './mentor/MentorConsole';
import AdminConsole from './admin/AdminConsole';

type Session = { accessToken: string; user: SessionUser };

const CONSOLES: Record<string, (props: { user: SessionUser; accessToken: string; onSignOut: () => void }) => ReactElement> = {
  candidate: CandidateConsole,
  recruiter: RecruiterConsole,
  placement_team: PlacementConsole,
  mentor: MentorConsole,
  super_admin: AdminConsole,
};

function readJson<T>(response: Response, fallback: T): Promise<T> {
  return response.text().then((text) => {
    if (!text.trim()) return fallback;
    try { return JSON.parse(text) as T; } catch { return fallback; }
  });
}

/**
 * One in-flight session restore for the whole page.
 *
 * Refresh tokens are single-use: the server rotates them and rejects the old
 * value. React StrictMode mounts effects twice in development, so two restore
 * calls would race — the loser got a 401 and cleared the session hint, which
 * then sent a valid session back to the login page. Sharing one promise makes
 * the double mount harmless.
 */
let restoreInFlight: Promise<Session | null> | null = null;

async function restoreSession(): Promise<Session | null> {
  if (restoreInFlight) return restoreInFlight;
  restoreInFlight = (async () => {
    try {
      const response = await fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'include' });
      if (!response.ok) return null;
      const result = await readJson<{ accessToken?: string; user?: SessionUser }>(response, {});
      if (!result.accessToken || !result.user) return null;
      const profileResponse = await fetch('/api/v1/auth/me', {
        headers: { Authorization: `Bearer ${result.accessToken}` },
        credentials: 'include',
      });
      const profile = profileResponse.ok ? await readJson<{ roles?: string[] }>(profileResponse, {}) : {};
      return { accessToken: result.accessToken, user: { ...result.user, roles: profile.roles } };
    } catch {
      return null;
    } finally {
      restoreInFlight = null;
    }
  })();
  return restoreInFlight;
}

/** Full-screen boot state while the refresh cookie is being checked. */
function BootScreen() {
  return <main className="session-loading" aria-label="Checking your session"><span /></main>;
}

/**
 * Turn a `?next=` value into a same-origin path, or null.
 *
 * The value reaches App only after the router's own login redirect, or from a
 * crafted link. Anything that could be read as a different origin (scheme,
 * //host, backslashes) is dropped, so a login page can never be used as an open
 * redirect.
 */
function safeNextPath(raw: string | null): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return null;
  return raw;
}

/**
 * The router for the whole app.
 *
 *   /                    public catalogue, one door per workspace
 *   /register            candidate self sign-up (legacy /register links)
 *   /<space>/login       that workspace's sign-in
 *   /<space>/*           the console for that role, with a real URL per screen
 *   anything else        NotFound, with a link back to the user's own home
 *
 * Authorization is enforced by the API; SpaceLayout only makes sure the URL and
 * the signed-in role agree, so a candidate never lands in the admin shell.
 */
export default function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(() => localStorage.getItem('placeprep_has_session') === 'true');

  useEffect(() => {
    if (localStorage.getItem('placeprep_has_session') !== 'true') return;
    let active = true;
    const timeout = setTimeout(() => { if (active) setCheckingSession(false); }, 8000);

    void (async () => {
      const restored = await restoreSession();
      clearTimeout(timeout);
      if (!active) return;
      if (restored) { setAccessToken(restored.accessToken); setSession(restored); }
      // A 401 means the refresh cookie is genuinely gone; only then drop the hint.
      else localStorage.removeItem('placeprep_has_session');
      setCheckingSession(false);
    })();

    return () => { active = false; clearTimeout(timeout); };
  }, []);

  const signOut = useCallback(async () => {
    try {
      await fetch('/api/v1/auth/logout', { method: 'POST', credentials: 'include' });
    } finally {
      localStorage.removeItem('placeprep_has_session');
      setAccessToken(null);
      setSession(null);
      navigate('/', { replace: true });
    }
  }, [navigate]);

  // The shared API client attaches the bearer token from module state, so it must
  // be kept in sync with the session (the old App.tsx did this and the rewrite
  // dropped it, which made every authenticated call return 401).
  useEffect(() => {
    setAccessToken(session?.accessToken ?? null);
  }, [session?.accessToken]);

  // A 401 from any request drops the session so the guard sends the user to the
  // sign-in page instead of leaving a half-empty console on screen.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      localStorage.removeItem('placeprep_has_session');
      setSession(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  if (checkingSession) return <BootScreen />;

  const role = session?.user.roles?.[0];
  const ownSpace = session ? spaceForRole(role) : null;
  const handleAuthenticated = (accessToken: string, user: SessionUser) => {
    localStorage.setItem('placeprep_has_session', 'true');
    setAccessToken(accessToken);
    setSession({ accessToken, user });
  };

  // Where a signed-in visitor should go when they open a login page (or a
  // legacy /register link): the page they were sent away from when the guard
  // redirect carried ?next=, otherwise their own home.
  const nextPath = safeNextPath(new URLSearchParams(location.search).get('next'));
  const signedInTarget = nextPath && ownSpace && (nextPath === ownSpace.home || nextPath.startsWith(`${ownSpace.home}/`))
    ? nextPath
    : ownSpace?.home ?? '/';

  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />

      {/* Legacy public sign-up links keep working. */}
      <Route
        path="/register"
        element={<Navigate replace to={session ? signedInTarget : '/candidate/login?mode=register'} />}
      />

      {/* Email links land on their own URLs, exactly as the API builds them
          (auth/mail.ts: /login/verify-email?token=…, /login/reset-password?token=…).
          They must not be signed in, so the token is the whole credential. */}
      <Route
        path="/login/verify-email"
        element={<AuthPage onAuthenticated={handleAuthenticated} space={PUBLIC_SPACES[0]} />}
      />
      <Route
        path="/login/reset-password"
        element={<AuthPage onAuthenticated={handleAuthenticated} space={PUBLIC_SPACES[0]} />}
      />

      {/* One sign-in page per workspace. /admin/login is the only admin entry.
          A signed-in user opening a login page goes back to the page they asked
          for (inside their own space) or to their home. */}
      {ROLE_SPACES.map((space) => (
        <Route
          key={space.loginPath}
          path={space.loginPath}
          element={session
            ? <Navigate replace to={signedInTarget} />
            : <AuthPage onAuthenticated={handleAuthenticated} space={space} />}
        />
      ))}

      {/* Each workspace is guarded per route. A candidate opening /admin/* gets
          the error page, never the admin shell; a signed-out visitor is sent to
          that space's login with ?next= pointing at what they asked for. */}
      {ROLE_SPACES.map((space) => {
        const Console = CONSOLES[space.role];
        return (
          <Route key={space.home} path={`${space.home}/*`} element={<SpaceLayout space={space} role={role} signedIn={Boolean(session)} />}>
            <Route
              path="*"
              element={session
                ? <Console accessToken={session.accessToken} user={session.user} onSignOut={() => { void signOut(); }} />
                : <NotFound pathname={location.pathname} role={role} isSignedIn={false} />}
            />
          </Route>
        );
      })}

      <Route path="*" element={<NotFound pathname={location.pathname} role={role} isSignedIn={Boolean(session)} />} />
    </Routes>
  );
}

export { DEFAULT_SPACE };
