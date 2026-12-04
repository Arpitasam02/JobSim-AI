/**
 * URL contract for the candidate space.
 *
 * Child components (overview, jobs, probability, assistant) still call
 * `onNavigate('Mock tests')` with a human section name. This module is the one
 * place that maps those names to real URLs, so a rename of a path never has to
 * touch nine screens. The route table in `CandidateConsole` is generated from
 * the same list, so a nav click and a typed URL always land on the same screen.
 */
export type CandidateSection = {
  key: string;
  path: string;
  label: string;
  /** The space home must match exactly, or it would swallow every sibling. */
  end?: boolean;
};

export const CANDIDATE_SECTIONS: readonly CandidateSection[] = [
  { key: 'Overview', path: '/candidate', label: 'Overview', end: true },
  { key: 'My resume', path: '/candidate/resume', label: 'My resume' },
  { key: 'Role matches', path: '/candidate/roles', label: 'Role matches' },
  { key: 'Skill roadmap', path: '/candidate/roadmap', label: 'Skill roadmap' },
  { key: 'Mock tests', path: '/candidate/tests', label: 'Mock tests' },
  { key: 'Mock interviews', path: '/candidate/interviews', label: 'Mock interviews' },
  { key: 'Explore jobs', path: '/candidate/jobs', label: 'Explore jobs' },
  { key: 'Placement probability', path: '/candidate/probability', label: 'Placement probability' },
];

const BY_KEY = new Map<string, string>(CANDIDATE_SECTIONS.map((section) => [section.key, section.path]));
const BY_PATH = new Map<string, string>(CANDIDATE_SECTIONS.map((section) => [section.path, section.key]));

/** Section name -> URL (unknown names fall back to the candidate home). */
export function candidatePath(section: string): string {
  return BY_KEY.get(section) ?? '/candidate';
}

/** URL -> section name, or null when the path is not a candidate screen. */
export function candidateSectionFromPath(pathname: string): string | null {
  return BY_PATH.get(pathname.replace(/\/+$/, '') || '/') ?? null;
}
