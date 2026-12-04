import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { DEFAULT_SPACE, PUBLIC_SPACES, ROLE_SPACES, isWithinSpace, spaceForRole, type RoleSpace } from '../shared/roles';

/**
 * Shown for any URL that is not part of the app.
 *
 * The important part is the "back to my home" link: a signed-in user is sent to
 * their own space, a signed-out visitor to the public home. When the requested
 * path belongs to another *public* workspace we say so; private spaces (the
 * platform admin) are never named, linked or hinted at — a signed-out visitor
 * who guesses `/admin` gets the same generic "page not found" as any other
 * unknown path.
 */
export default function NotFound({
  pathname,
  role,
  isSignedIn,
}: {
  pathname: string;
  role?: string;
  isSignedIn: boolean;
}) {
  const ownSpace: RoleSpace = isSignedIn ? spaceForRole(role) : DEFAULT_SPACE;
  const otherSpace = isSignedIn
    ? PUBLIC_SPACES.find((space) => !isWithinSpace(pathname, ownSpace) && isWithinSpace(pathname, space)) ?? null
    : null;
  const knownSpace = otherSpace !== null;
  const switchable = PUBLIC_SPACES.filter((space) => space.home !== ownSpace.home);

  return (
    <main className="not-found">
      <div className="not-found-card">
        <span className="not-found-mark"><Compass size={26} /></span>
        <p className="ui-kicker">{knownSpace ? 'Wrong workspace' : 'Page not found'}</p>
        <h1>{knownSpace ? `That page lives in the ${otherSpace?.label} workspace` : 'This page does not exist'}</h1>
        <p>
          {knownSpace
            ? `You are signed in to the ${ownSpace.label} workspace, so that address is not available here.`
            : <>Nothing is served at <code>{redact(pathname)}</code>. Check the address, or continue from your home page.</>}
        </p>

        <div className="not-found-actions">
          {isSignedIn ? (
            <Link className="ui-btn ui-btn--primary" to={ownSpace.home}>
              <ArrowLeft size={15} /> Back to {ownSpace.label.toLowerCase()} home
            </Link>
          ) : (
            <>
              <Link className="ui-btn ui-btn--primary" to="/"><ArrowLeft size={15} /> Back to home</Link>
              <Link className="ui-btn ui-btn--ghost" to={ownSpace.loginPath}>Sign in as {ownSpace.label.toLowerCase()}</Link>
            </>
          )}
        </div>

        {switchable.length > 0 && (
          <p className="not-found-links">
            {isSignedIn ? 'Sign in to another workspace: ' : 'Sign in as: '}
            {switchable.map((space, index) => (
              <span key={space.role}>
                {index > 0 ? ' · ' : ''}
                <Link to={space.loginPath}>{space.label}</Link>
              </span>
            ))}
          </p>
        )}
      </div>
    </main>
  );
}

/**
 * Hide the private-space segment from any echoed path, so a mistyped or
 * guessed admin URL never confirms that the admin area exists.
 */
function redact(pathname: string): string {
  for (const space of ROLE_SPACES) {
    if (space.private && isWithinSpace(pathname, space)) return '/';
  }
  return pathname;
}
