import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight, BookOpen, BriefcaseBusiness, CheckCircle2, ClipboardCheck, FileText, Flame, Mic2, Target, TrendingUp, Trophy, Zap,
} from 'lucide-react';
import { api, describeError, formatCurrency } from '../shared/client';
import { Alert, Empty, Loading, Meter, Panel, Stat, useCelebrationToast } from '../shared/ui';
import type { SessionUser } from '../shared/session';

type DashboardData = {
  resumeHealth: number;
  dataAnalystFit: number;
  hasAnalyzedResume: boolean;
  topRoleMatch: { roleName: string; score: number } | null;
};

type Engagement = {
  streak: {
    currentStreak: number; longestStreak: number; totalPracticeDays: number; practicedToday: boolean;
    week: Array<{ date: string; label: string; active: boolean; isToday: boolean }>;
  };
  goal: {
    targetPoints: number; achievedPoints: number; completed: boolean; percent: number;
    suggestions: Array<{ label: string; points: number; section: string }>;
    cheer: string;
  };
  xp: { total: number; thisWeek: number; recent: Array<{ label: string; points: number; createdAt: string }> };
  nextMilestone: number | null;
  milestones: number[];
};

type Application = { id: string; status: string; stage: string; applied_at: string; title: string; company_name: string; match_score: number | null };
type Job = { id: string; title: string; company_name: string; location: string | null; experience_level: string; package_min: number | null; package_max: number | null; fit_score: number | null; industry: string | null; deadline: string | null };
type Interview = { id: string; interview_type: string; status: string; role_name: string | null; overall_score: number | null; started_at: string };

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

export default function CandidateOverview({
  user,
  accessToken: _accessToken,
  onNavigate,
  onEngagement,
}: {
  user: SessionUser;
  accessToken: string;
  onNavigate: (section: string) => void;
  onEngagement?: (data: Engagement) => void;
}) {
  const [summary, setSummary] = useState<DashboardData | null>(null);
  const [engagement, setEngagement] = useState<Engagement | null>(null);
  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const toast = useCelebrationToast();

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [summaryResult, engagementResult, applicationsResult, jobsResult, interviewsResult] = await Promise.all([
        api<DashboardData>('/api/v1/me/dashboard'),
        api<Engagement>('/api/v1/engagement/summary').catch(() => null),
        api<{ applications: Application[] }>('/api/v1/jobs/applications/mine').catch(() => ({ applications: [] })),
        api<{ jobs: Job[] }>('/api/v1/jobs?pageSize=6').catch(() => ({ jobs: [] })),
        api<{ interviews: Interview[] }>('/api/v1/interviews').catch(() => ({ interviews: [] })),
      ]);
      setSummary(summaryResult);
      setEngagement(engagementResult);
      if (engagementResult) onEngagement?.(engagementResult);
      setApplications(applicationsResult.applications ?? []);
      setJobs(jobsResult.jobs ?? []);
      setInterviews(interviewsResult.interviews ?? []);
    } catch (cause) {
      setError(describeError(cause, 'Your dashboard could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [onEngagement]);

  useEffect(() => { void load(); }, [load]);

  async function quickLog(section: string) {
    if (section === 'Mock tests') onNavigate('Mock tests');
    else if (section === 'Mock interviews') onNavigate('Mock interviews');
    else if (section === 'My resume') onNavigate('My resume');
    else onNavigate(section);
    void toast;
  }

  if (loading && !summary) return <Loading label="Loading your dashboard" />;

  const hasResume = Boolean(summary?.hasAnalyzedResume);
  const resumeHealth = hasResume ? Number(summary?.resumeHealth ?? 0) : 0;
  const roleFit = hasResume && summary?.topRoleMatch ? summary.topRoleMatch : null;
  const completedInterviews = interviews.filter((item) => item.status === 'completed');
  const averageInterview = completedInterviews.length
    ? Math.round((completedInterviews.reduce((sum, item) => sum + (item.overall_score ?? 0), 0) / completedInterviews.length) * 10)
    : null;
  const interviewsInProgress = interviews.filter((item) => item.status === 'in_progress').length;

  return (
    <>
      {toast.node}

      {engagement?.goal.completed && (
        <div className="celebration" role="status">
          <span className="streak-flame" aria-hidden="true">🎉</span>
          <div>
            <strong>Today’s goal is complete. You’re on fire.</strong>
            <p>{engagement.goal.achievedPoints} XP earned today · {engagement.streak.currentStreak}-day streak secured. Come back tomorrow to protect it.</p>
          </div>
          <button className="ui-btn ui-btn--sm" style={{ marginLeft: 'auto', background: '#fff', color: '#7a5312' }} onClick={() => onNavigate('Mock tests')} type="button">
            Keep going <ArrowRight size={14} />
          </button>
        </div>
      )}

      <section className="welcome-row welcome-row--hero">
        <div>
          <div className="eyebrow"><span className="eyebrow-dot" /> {new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}</div>
          <h1>{greeting()}, {user.name.split(' ')[0]}<span className="wave">.</span></h1>
          <p className="welcome-subtitle">
            {engagement
              ? engagement.streak.practicedToday
                ? `You’ve practised today — ${engagement.goal.achievedPoints}/${engagement.goal.targetPoints} XP toward your goal. Keep the momentum.`
                : `You haven’t practised today yet. One quick win keeps your ${engagement.streak.currentStreak}-day streak alive.`
              : 'Here is where things stand today.'}
          </p>
        </div>
        <div className="ui-inline">
          <button className="ui-btn ui-btn--ghost" onClick={() => onNavigate('Explore jobs')} type="button"><BriefcaseBusiness size={16} /> Explore jobs</button>
          <button className="ui-btn ui-btn--primary" onClick={() => onNavigate('Mock interviews')} type="button"><Mic2 size={16} /> Start practice</button>
        </div>
      </section>

      {error && <Alert tone="error" title="Could not load everything" onRetry={() => { void load(); }}>{error}</Alert>}

      {/* Honest scoring (request #2): every metric stays at 0 until a resume exists. */}
      <section className="ui-grid ui-grid--4" aria-label="Preparation scores">
        <Stat
          label="Resume health"
          value={hasResume ? resumeHealth : '—'}
          unit={hasResume ? '/ 100' : undefined}
          tone={hasResume && resumeHealth >= 75 ? 'brand' : 'default'}
          icon={<FileText size={14} />}
          note={hasResume ? (resumeHealth >= 80 ? 'Ready to apply' : resumeHealth >= 65 ? 'Nearly ready — a few fixes' : 'Needs improvement') : 'Upload a resume to begin — score stays at 0 until then'}
        />
        <Stat
          label="Role fit"
          value={roleFit ? roleFit.score : '—'}
          unit={roleFit ? '%' : undefined}
          tone={roleFit ? 'brand' : 'default'}
          icon={<Target size={14} />}
          note={roleFit ? `Top match: ${roleFit.roleName}` : '0 until your resume is analysed'}
        />
        <Stat
          label="Data analyst fit"
          value={hasResume ? summary?.dataAnalystFit ?? 0 : '—'}
          unit={hasResume ? '%' : undefined}
          icon={<TrendingUp size={14} />}
          note={hasResume ? 'Measured against the Data Analyst profile' : '0 until your resume is analysed'}
        />
        <Stat
          label="Interview readiness"
          value={averageInterview ?? '—'}
          unit={averageInterview !== null ? '/ 100' : undefined}
          icon={<Mic2 size={14} />}
          note={averageInterview !== null
            ? `From ${completedInterviews.length} completed session${completedInterviews.length === 1 ? '' : 's'}`
            : interviewsInProgress ? 'Session in progress — finish it to score' : 'Complete a mock interview to measure'}
        />
      </section>

      <section className="ui-grid ui-grid--wide">
        {/* Streak + daily goal (request #8) */}
        {engagement ? (
          <div className="streak-card">
            <div className="streak-card-head">
              <div className="ui-inline">
                <span className="streak-flame" aria-hidden="true"><Flame size={24} /></span>
                <div>
                  <div style={{ fontSize: 'var(--text-xs)', letterSpacing: '0.14em', textTransform: 'uppercase', opacity: 0.8 }}>Your streak</div>
                  <div className="streak-count">{engagement.streak.currentStreak}<small>day{engagement.streak.currentStreak === 1 ? '' : 's'}</small></div>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div className="ui-chip" style={{ background: 'rgba(255,255,255,0.16)', color: '#fff' }}><Zap size={13} /> {engagement.xp.total} XP total</div>
                {engagement.nextMilestone && <div style={{ fontSize: 'var(--text-xs)', marginTop: 6, opacity: 0.85 }}>{engagement.nextMilestone - engagement.streak.currentStreak} days to a {engagement.nextMilestone}-day badge</div>}
              </div>
            </div>

            <div className="streak-week" aria-label="Activity in the last seven days">
              {engagement.streak.week.map((day) => (
                <div key={day.date} className={`streak-day ${day.active ? 'is-done' : ''} ${day.isToday ? 'is-today' : ''}`} title={day.date}>
                  <span>{day.label}</span>
                  <span className="dot" />
                </div>
              ))}
            </div>

            <div className="ui-inline" style={{ justifyContent: 'space-between', gap: 16 }}>
              <div>
                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 700 }}>
                  {engagement.goal.completed ? 'Daily goal complete 🎯' : `${engagement.goal.achievedPoints} / ${engagement.goal.targetPoints} XP today`}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', opacity: 0.85, maxWidth: '44ch' }}>{engagement.goal.cheer}</div>
              </div>
              <div className="ui-inline" style={{ gap: 8 }}>
                {engagement.goal.suggestions.slice(0, 2).map((suggestion) => (
                  <button
                    key={suggestion.label}
                    className="ui-btn ui-btn--sm"
                    style={{ background: 'rgba(255,255,255,0.18)', color: '#fff' }}
                    onClick={() => { void quickLog(suggestion.section); }}
                    type="button"
                  >
                    {suggestion.label} +{suggestion.points}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <Panel title="Start your streak" kicker="Daily habit">
            <p className="ui-muted">Complete one practice activity today to begin a streak. Points: test +25, interview +30, roadmap task +10.</p>
          </Panel>
        )}

        <Panel title="Today’s focus" kicker="Smart next step">
          <ol className="ui-list">
            {[
              !hasResume && { label: 'Upload and analyse your resume', section: 'My resume', done: false },
              hasResume && resumeHealth < 75 && { label: 'Fix the top resume finding', section: 'My resume', done: false },
              roleFit && roleFit.score < 60 && { label: `Close gaps for ${roleFit.roleName}`, section: 'Skill roadmap', done: false },
              !engagement?.streak.practicedToday && { label: 'Log today’s practice (keeps your streak)', section: 'Mock tests', done: false },
              applications.length === 0 && { label: 'Apply to your first opening', section: 'Explore jobs', done: false },
              { label: 'Run a level-matched mock interview', section: 'Mock interviews', done: false },
            ].filter(Boolean).slice(0, 4).map((item) => {
              const step = item as { label: string; section: string; done: boolean };
              return (
                <li key={step.label}>
                  <CheckCircle2 size={17} color="var(--brand-500)" />
                  <span style={{ flex: 1 }}>{step.label}</span>
                  <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => onNavigate(step.section)} type="button">Go</button>
                </li>
              );
            })}
          </ol>
        </Panel>
      </section>

      <section className="ui-grid ui-grid--3">
        <Panel
          title="Applications"
          kicker="Your pipeline"
          actions={<button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => onNavigate('Explore jobs')} type="button">Browse <ArrowRight size={14} /></button>}
        >
          {applications.length === 0 ? (
            <Empty title="No applications yet" action={<button className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => onNavigate('Explore jobs')} type="button">Find a role</button>}>
              Filter by field and experience level, then apply with your primary resume.
            </Empty>
          ) : (
            <ul className="ui-list">
              {applications.slice(0, 4).map((application) => (
                <li key={application.id}>
                  <BriefcaseBusiness size={16} color="var(--brand-500)" />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 'var(--text-sm)' }}>{application.title}</strong>
                    <small className="ui-muted">{application.company_name}</small>
                  </div>
                  <span className="ui-chip ui-chip--brand">{application.stage}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Recommended roles"
          kicker="Matched to you"
          actions={<button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => onNavigate('Role matches')} type="button">All matches</button>}
        >
          {jobs.length === 0 ? (
            <Empty title="No open jobs yet">New postings appear here as companies publish them.</Empty>
          ) : (
            <ul className="ui-list">
              {jobs.slice(0, 4).map((job) => (
                <li key={job.id}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ display: 'block', fontSize: 'var(--text-sm)' }}>{job.title}</strong>
                    <small className="ui-muted">{job.company_name} · {job.location ?? 'Location TBC'} · {formatCurrency(job.package_min)}</small>
                  </div>
                  {job.fit_score !== null && <span className="ui-chip ui-chip--brand">{Math.round(job.fit_score)}% fit</span>}
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="Your progress" kicker="At a glance">
          <div className="ui-stack" style={{ gap: 16 }}>
            <div>
              <div className="ui-progress-label"><span>Resume readiness</span><span>{hasResume ? `${resumeHealth}%` : 'No resume'}</span></div>
              <Meter value={resumeHealth} />
            </div>
            <div>
              <div className="ui-progress-label"><span>Best role fit</span><span>{roleFit ? `${roleFit.score}%` : '—'}</span></div>
              <Meter value={roleFit?.score ?? 0} accent />
            </div>
            <div>
              <div className="ui-progress-label"><span>Daily goal</span><span>{engagement ? `${engagement.goal.achievedPoints}/${engagement.goal.targetPoints} XP` : '—'}</span></div>
              <Meter value={engagement?.goal.percent ?? 0} />
            </div>
            <div className="ui-divider" />
            <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
              <div className="ui-stat-label"><Trophy size={14} /> Longest streak</div>
              <strong>{engagement?.streak.longestStreak ?? 0} days</strong>
            </div>
            <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
              <div className="ui-stat-label"><BookOpen size={14} /> Practice days</div>
              <strong>{engagement?.streak.totalPracticeDays ?? 0}</strong>
            </div>
          </div>
        </Panel>
      </section>

      <section className="practice-strip">
        <div className="practice-art" aria-hidden="true">
          <span className="art-ring ring-one" /><span className="art-ring ring-two" /><span className="art-star">✦</span>
        </div>
        <div className="practice-copy">
          <span className="section-kicker">QUICK WIN</span>
          <h2>A 10-minute mock test keeps the streak alive</h2>
          <p>Short practice compounds: one test today is worth {engagement ? 'more than' : 'more than'} a perfect plan tomorrow.</p>
        </div>
        <button className="ui-btn ui-btn--primary" onClick={() => onNavigate('Mock tests')} type="button"><ClipboardCheck size={16} /> Take a mock test</button>
      </section>
    </>
  );
}
