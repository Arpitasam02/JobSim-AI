import { Navigate, Outlet, useLocation } from 'react-router-dom';
import NotFound from './NotFound';
import { isWithinSpace, spaceForRole, type RoleSpace } from './roles';

/**
 * Route guard for one workspace.
 *
 * The route table in `App.tsx` only renders a console for the role that owns
 * the space, so a signed-in candidate opening /admin/* sees the error page and
 * never the admin shell, and a signed-out visitor is sent to that space's login
 * with a `?next=` return path. Authorization itself is enforced by the API;
 * this guard only keeps the URL and the signed-in role in agreement.
 */
export function SpaceLayout({
  space,
  role,
  signedIn,
}: {
  space: RoleSpace;
  role: string | undefined;
  signedIn: boolean;
}) {
  const location = useLocation();

  if (!signedIn) {
    const next = `${location.pathname}${location.search}`;
    return <Navigate replace to={`${space.loginPath}?next=${encodeURIComponent(next)}`} />;
  }

  const ownSpace = spaceForRole(role);
  if (ownSpace.home !== space.home || !isWithinSpace(location.pathname, space)) {
    return <NotFound pathname={location.pathname} role={role} isSignedIn />;
  }

  return <Outlet />;
}

/**
 * Where a signed-in user should land after opening a login page.
 *
 * The login page reads `?next=` (set by the guard above, or by landing links)
 * and only honours it when it points inside the workspace being signed in to,
 * so a crafted link cannot bounce a candidate into /admin. Anything else lands
 * on the space home.
 */
export function postLoginTarget(next: string | null, home: string): string {
  if (!next) return home;
  const trimmed = next.replace(/\s+$/, '');
  return trimmed === home || trimmed.startsWith(`${home}/`) ? trimmed : home;
}
