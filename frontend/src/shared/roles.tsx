import type { ReactNode } from 'react';
import { Briefcase, Building2, GraduationCap, HeartHandshake, ShieldCheck, UserRound } from 'lucide-react';

/**
 * One definition per account type, shared by the landing page, the per-role
 * login pages and the redirect guards, so a URL can never drift from a role.
 */
export type RoleSpace = {
  /** Account role slug stored in the database. */
  role: string;
  /** Human name. */
  label: string;
  /** One-line description for the catalogue. */
  description: string;
  /** Frontend space, e.g. '/candidate'. */
  home: string;
  /** Login page, e.g. '/candidate/login'. */
  loginPath: string;
  icon: ReactNode;
  /** Public self sign-up allowed for this role. */
  selfService: boolean;
  /**
   * Hidden from every public surface (landing page, sign-in dialogs, login
   * switch links, 404 page). A private space is reached only by its own URL.
   */
  private?: boolean;
};

export const ROLE_SPACES: RoleSpace[] = [
  {
    role: 'candidate',
    label: 'Candidate',
    description: 'Upload a resume, get scored, practise interviews, apply to jobs.',
    home: '/candidate',
    loginPath: '/candidate/login',
    icon: <UserRound size={20} />,
    selfService: true,
  },
  {
    role: 'recruiter',
    label: 'Recruiter',
    description: 'Post roles, review ranked applicants, run company assessments.',
    home: '/recruiter',
    loginPath: '/recruiter/login',
    icon: <Briefcase size={20} />,
    selfService: true,
  },
  {
    role: 'placement_team',
    label: 'Placement team',
    description: 'Manage students, batches, campus drives and outcomes.',
    home: '/placement',
    loginPath: '/placement/login',
    icon: <Building2 size={20} />,
    selfService: false,
  },
  {
    role: 'mentor',
    label: 'Mentor',
    description: 'Review assigned mentees, give feedback, assign practice.',
    home: '/mentor',
    loginPath: '/mentor/login',
    icon: <HeartHandshake size={20} />,
    selfService: false,
  },
  {
    role: 'super_admin',
    label: 'Platform admin',
    description: 'Operate users, catalogue, audit and platform health.',
    home: '/admin',
    loginPath: '/admin/login',
    icon: <ShieldCheck size={20} />,
    selfService: false,
    private: true,
  },
];

export const DEFAULT_SPACE = ROLE_SPACES[0];

/**
 * Spaces that appear anywhere in the public product (landing, dialogs, login
 * pages, the 404 page). The platform-admin space is deliberately absent: it is
 * not advertised, linked or listed, and is reachable only by typing its URL.
 */
export const PUBLIC_SPACES: RoleSpace[] = ROLE_SPACES.filter((space) => !space.private);

export function spaceForRole(role: string | undefined): RoleSpace {
  return ROLE_SPACES.find((space) => space.role === role) ?? DEFAULT_SPACE;
}

/** True when `pathname` belongs to `space` (its home or a sub-path). */
export function isWithinSpace(pathname: string, space: RoleSpace): boolean {
  return pathname === space.home || pathname.startsWith(`${space.home}/`);
}

/** Brand mark shared by the landing and login screens. */
export const PRODUCT_NAME = 'placeprep.ai';
export const PRODUCT_ICON = <GraduationCap size={20} strokeWidth={2.2} />;
