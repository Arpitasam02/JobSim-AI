import { GraduationCap } from 'lucide-react';
import type { SessionUser } from '../auth/AuthPage';

/**
 * Shared frame for the Placement Officer, Mentor and Super Admin workspaces.
 *
 * Kept deliberately thin: these three roles have a single console rather than
 * the candidate's multi-section navigation, so the frame only provides the
 * brand bar, the role label and the sign-out control.
 */
export default function RoleDashboard({
  user,
  roleLabel,
  onSignOut,
  children,
}: {
  user: SessionUser;
  roleLabel: string;
  onSignOut: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="app-shell recruiter-shell">
      <header className="recruiter-topbar">
        <a className="brand" href="#workspace">
          <span className="brand-mark"><GraduationCap size={19} strokeWidth={2.2} /></span>
          <span>placeprep<span className="brand-ai">.ai</span></span>
        </a>
        <span className="recruiter-account">{user.name} · {roleLabel}</span>
        <button className="top-avatar" aria-label="Sign out" onClick={onSignOut} type="button">
          {user.name.slice(0, 2).toUpperCase()}
        </button>
      </header>
      <main className="recruiter-main">{children}</main>
    </div>
  );
}
