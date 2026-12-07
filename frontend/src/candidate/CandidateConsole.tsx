import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  BookOpen, BriefcaseBusiness, ClipboardCheck, FileText, LayoutDashboard, Mic2, Target, TrendingUp,
} from 'lucide-react';
import { api, describeError } from '../shared/client';
import type { SessionUser } from '../shared/session';
import { Alert, ConsoleShell, useCelebrationToast, type NavItem } from '../shared/ui';
import NotFound from '../shared/NotFound';
import StudyAssistant from '../assistant/StudyAssistant';
import CandidateOverview from './CandidateOverview';
import CandidateJobsWorkspace from './CandidateJobs';
import ResumeWorkspace from '../resumes/ResumeWorkspace';
import RoleWorkspace from '../roles/RoleWorkspace';
import AssessmentWorkspace from '../assessments/AssessmentWorkspace';
import InterviewWorkspace from '../interviews/InterviewWorkspace';
import PlacementProbability from './PlacementProbability';
import { CANDIDATE_SECTIONS, candidatePath } from './sections';

type Engagement = { streak: { currentStreak: number; practicedToday: boolean }; goal: { achievedPoints: number; targetPoints: number; completed: boolean } };

const SECTION_ICONS: Record<string, NavItem['icon']> = {
  Overview: <LayoutDashboard size={18} strokeWidth={1.8} />,
  'My resume': <FileText size={18} strokeWidth={1.8} />,
  'Role matches': <Target size={18} strokeWidth={1.8} />,
  'Skill roadmap': <BookOpen size={18} strokeWidth={1.8} />,
  'Mock tests': <ClipboardCheck size={18} strokeWidth={1.8} />,
  'Mock interviews': <Mic2 size={18} strokeWidth={1.8} />,
  'Explore jobs': <BriefcaseBusiness size={18} strokeWidth={1.8} />,
  'Placement probability': <TrendingUp size={18} strokeWidth={1.8} />,
};

export default function CandidateConsole({ user, accessToken, onSignOut }: { user: SessionUser; accessToken: string; onSignOut: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [engagement, setEngagement] = useState<Engagement | null>(null);
  const [loadError, setLoadError] = useState('');
  const toast = useCelebrationToast();

  /** Child workspaces call this with a section name; it becomes a real URL. */
  const setActive = useCallback((next: string) => {
    navigate(candidatePath(next));
  }, [navigate]);

  const refreshEngagement = useCallback(async () => {
    try {
      setEngagement(await api<Engagement>('/api/v1/engagement/summary'));
      setLoadError('');
    } catch (cause) {
      setLoadError(describeError(cause, 'Your engagement summary could not be loaded.'));
    }
  }, []);

  useEffect(() => { void refreshEngagement(); }, [refreshEngagement]);

  /** Any action that earns XP calls this; it refreshes the streak and shows a toast. */
  const handleEngagement = useCallback((payload: unknown) => {
    const result = payload as { points?: number; cheer?: string; newlyCompleted?: boolean; milestone?: number | null } | null;
    if (!result) return;
    if (result.cheer) toast.show(result.cheer, result.points);
    if (result.newlyCompleted) toast.show('Daily goal complete! 🎉 Come back tomorrow to keep the streak.', result.points);
    if (result.milestone) toast.show(`🔥 ${result.milestone}-day streak reached!`, undefined);
    void refreshEngagement();
  }, [refreshEngagement, toast]);

  function practiceRole(roleId: string) {
    localStorage.setItem('placeprep_interview_role_id', roleId);
    setActive('Mock interviews');
  }

  const nav: NavItem[] = CANDIDATE_SECTIONS.map((section) => ({
    key: section.key,
    path: section.path,
    label: section.label,
    end: Boolean(section.end),
    icon: SECTION_ICONS[section.key],
    ...(section.key === 'Overview' && engagement && engagement.streak.currentStreak > 0
      ? { badge: `🔥${engagement.streak.currentStreak}` }
      : {}),
  }));

  // The screens themselves never change: each route just renders the one it names.
  const screens: Array<{ key: string; element: React.ReactNode }> = [
    { key: 'Overview', element: <CandidateOverview accessToken={accessToken} onEngagement={(data) => setEngagement(data as Engagement)} onNavigate={setActive} user={user} /> },
    { key: 'My resume', element: <ResumeWorkspace accessToken={accessToken} onEngagement={handleEngagement} /> },
    { key: 'Role matches', element: <RoleWorkspace accessToken={accessToken} onEngagement={handleEngagement} view="roles" onNavigate={() => setActive('Skill roadmap')} /> },
    { key: 'Skill roadmap', element: <RoleWorkspace accessToken={accessToken} onEngagement={handleEngagement} view="roadmap" /> },
    { key: 'Mock tests', element: <AssessmentWorkspace accessToken={accessToken} onEngagement={handleEngagement} /> },
    { key: 'Mock interviews', element: <InterviewWorkspace accessToken={accessToken} onEngagement={handleEngagement} /> },
    {
      key: 'Explore jobs',
      element: (
        <CandidateJobsWorkspace
          accessToken={accessToken}
          onEngagement={handleEngagement}
          onNavigate={setActive}
          onPracticeRole={practiceRole}
        />
      ),
    },
    { key: 'Placement probability', element: <PlacementProbability onNavigate={setActive} /> },
  ];

  return (
    <>
      <ConsoleShell
        activePath={location.pathname}
        nav={nav}
        onSignOut={onSignOut}
        productName="placeprep.ai"
        subtitle={engagement ? `${engagement.goal.achievedPoints}/${engagement.goal.targetPoints} XP today · ${engagement.streak.currentStreak}-day streak` : 'Your placement preparation workspace'}
        user={user}
        workspaceName="Candidate space"
        footNote={(
          <div className="console-hint">
            <strong>{engagement?.streak.practicedToday ? 'Streak safe today ✅' : 'Keep your streak alive'}</strong>
            {engagement?.streak.practicedToday
              ? 'You already practised today. Every extra task still earns XP.'
              : 'One mock test (25 XP) or interview (30 XP) keeps the chain going.'}
          </div>
        )}
        headerActions={(
          <button className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => setAssistantOpen(true)} type="button">
            Ask AI
          </button>
        )}
      >
        {loadError && <Alert tone="warn" title="Heads up">{loadError}</Alert>}

        <Routes>
          {/* /candidate is the Overview screen; it matches exactly so it does not
              swallow /candidate/jobs and friends. */}
          {CANDIDATE_SECTIONS.filter((section) => section.path === '/candidate').map((section) => (
            <Route key={section.key} index element={screens.find((item) => item.key === section.key)?.element} />
          ))}
          {CANDIDATE_SECTIONS.filter((section) => section.path !== '/candidate').map((section) => (
            <Route key={section.key} path={section.path.slice('/candidate'.length)} element={screens.find((item) => item.key === section.key)?.element} />
          ))}
          {/* An unknown path inside this space is not silently shown as the
              home screen: keep the URL and say the page does not exist. */}
          <Route path="*" element={<NotFound pathname={location.pathname} role={user.roles?.[0]} isSignedIn />} />
        </Routes>
      </ConsoleShell>

      <StudyAssistant
        onClose={() => setAssistantOpen(false)}
        onNavigate={setActive}
        onOpen={() => setAssistantOpen(true)}
        open={assistantOpen}
      />
      {toast.node}
    </>
  );
}
