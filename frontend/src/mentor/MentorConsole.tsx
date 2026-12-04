import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2, ClipboardList, HeartHandshake, LayoutDashboard, MessageSquare, Send, Users,
} from 'lucide-react';
import type { SessionUser } from '../shared/session';
import { api, describeError, formatDate, timeAgo } from '../shared/client';
import { Alert, ConsoleShell, Empty, Loading, Meter, Panel, Stat, type NavItem } from '../shared/ui';
import { createSectionRouting } from '../shared/sections';
import NotFound from '../shared/NotFound';

/**
 * URL contract for the mentor space.
 *   /mentor               Overview
 *   /mentor/mentees       My mentees (choose a mentee, review, assign tasks)
 *   /mentor/reviews       Review queue
 *   /mentor/feedback      Feedback thread
 */
const ROUTES = createSectionRouting('/mentor', [
  { name: 'Overview', label: 'Overview', end: true },
  { name: 'Mentees', slug: 'mentees', label: 'My mentees' },
  { name: 'Review queue', slug: 'reviews', label: 'Review queue' },
  { name: 'Feedback', slug: 'feedback' },
]);

type Mentee = {
  id: string; name: string; email: string; focus: string; status: string; branch: string | null; cgpa: number | null;
  resume_score: number | null; verdict: string | null; tasks_done: number; tasks_total: number; streak: number | null;
  best_test: number | null; applications: number; last_review: string | null;
};
type Progress = {
  progress: { roadmapCompleted: number; roadmapTotal: number; roadmapPercent: number };
  tasks: Array<{ id: string; title: string; week_number: number; completed_at: string | null; due_at: string | null }>;
  attempts: Array<{ title: string; score: number | null; status: string; submitted_at: string | null }>;
  interviews: Array<{ interview_type: string; difficulty: string; max_level: number; status: string; started_at: string; score: number | null }>;
  streak: { current_streak: number; longest_streak: number };
  applications: Array<{ status: string; stage: string; applied_at: string; title: string; company: string }>;
};
type Feedback = { id: string; rating: number | null; body: string; created_at: string };

function useMentorData() {
  const [mentees, setMentees] = useState<Mentee[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [feedback, setFeedback] = useState<Feedback[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await api<{ roster: Mentee[] }>('/api/v1/mentor/roster');
      setMentees(result.roster ?? []);
      setSelected((current) => current ?? result.roster?.[0]?.id ?? null);
    } catch (cause) {
      setError(describeError(cause, 'Mentee data could not be loaded.'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!selected) return;
    Promise.all([
      api<Progress>(`/api/v1/mentor/mentees/${selected}/progress`).catch(() => null),
      api<{ feedback: Feedback[] }>(`/api/v1/mentor/mentees/${selected}/feedback`).catch(() => ({ feedback: [] })),
    ]).then(([progressResult, feedbackResult]) => {
      setProgress(progressResult);
      setFeedback(feedbackResult.feedback ?? []);
    });
  }, [selected]);

  return {
    mentees, selected, setSelected, progress, setProgress, feedback, setFeedback, loading, busy, error, notice, load,
    setBusy, setError, setNotice,
  };
}

type MentorData = ReturnType<typeof useMentorData>;

const pendingOf = (mentees: Mentee[]) => mentees.filter((mentee) => !mentee.last_review);

/* ── Overview ─────────────────────────────────────────────────────────── */

function MentorOverview({ data, navigate }: { data: MentorData; navigate: (section: string) => void }) {
  const { mentees } = data;
  const pending = pendingOf(mentees);
  return (
    <>
      <div className="ui-grid ui-grid--3">
        <Stat label="Active mentees" value={mentees.filter((mentee) => mentee.status === 'active').length} note={`${mentees.length} total`} icon={<Users size={14} />} />
        <Stat label="Awaiting first review" value={pending.length} note="Review their resume to unblock them" tone="accent" icon={<ClipboardList size={14} />} />
        <Stat label="Average resume health" value={Math.round(mentees.reduce((sum, mentee) => sum + (mentee.resume_score ?? 0), 0) / Math.max(1, mentees.length))} unit="/100" tone="brand" icon={<CheckCircle2 size={14} />} />
      </div>
      <Panel title="Roster" kicker="Mentee health at a glance">
        {mentees.length === 0 ? <Empty title="No mentees assigned">The placement team assigns mentees to you.</Empty> : (
          <div className="ui-table-wrap">
            <table className="ui-table">
              <thead><tr><th>Name</th><th>Resume</th><th>Roadmap</th><th>Streak</th><th>Best test</th><th>Review</th></tr></thead>
              <tbody>
                {mentees.map((mentee) => (
                  <tr key={mentee.id} style={{ cursor: 'pointer' }} onClick={() => { data.setSelected(mentee.id); navigate('Mentees'); }}>
                    <td><strong>{mentee.name}</strong><br /><small className="ui-muted">{mentee.focus || mentee.branch || 'Mentee'}</small></td>
                    <td>{mentee.resume_score !== null ? <span className={`ui-chip ${mentee.resume_score >= 75 ? 'ui-chip--brand' : mentee.resume_score >= 60 ? 'ui-chip--accent' : 'ui-chip--danger'}`}>{Math.round(mentee.resume_score)}%</span> : <span className="ui-chip">No resume</span>}</td>
                    <td style={{ minWidth: 120 }}><div className="ui-progress-label"><span>{mentee.tasks_done}/{mentee.tasks_total}</span></div><Meter value={mentee.tasks_total ? (mentee.tasks_done / mentee.tasks_total) * 100 : 0} /></td>
                    <td>{mentee.streak ?? 0} 🔥</td>
                    <td>{mentee.best_test !== null ? `${Math.round(mentee.best_test)}%` : '—'}</td>
                    <td>{mentee.last_review ? <span className="ui-chip ui-chip--brand">{mentee.last_review}</span> : <span className="ui-chip ui-chip--accent">Needed</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </>
  );
}

/* ── Mentee workspace ─────────────────────────────────────────────────── */

function MentorWorkspace({ data, tab }: { data: MentorData; tab: 'Mentees' | 'Feedback' }) {
  const { mentees, selected, progress, feedback } = data;
  const [feedbackDraft, setFeedbackDraft] = useState('');
  const [rating, setRating] = useState(4);
  const [taskDraft, setTaskDraft] = useState({ title: '', description: '' });
  const [reviewDraft, setReviewDraft] = useState({ decision: 'approved' as 'approved' | 'needs_work' | 'flagged', summary: '' });

  async function sendFeedback(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !feedbackDraft.trim()) return;
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      const result = await api<{ feedback: Feedback }>(`/api/v1/mentor/mentees/${selected}/feedback`, {
        method: 'POST',
        body: { body: feedbackDraft, rating },
      });
      data.setFeedback((current) => [result.feedback, ...current]);
      setFeedbackDraft('');
      data.setNotice('Feedback sent to your mentee.');
    } catch (cause) {
      data.setError(describeError(cause, 'Feedback could not be sent.'));
    } finally { data.setBusy(false); }
  }

  async function assignTask(event: React.FormEvent) {
    event.preventDefault();
    if (!selected || !taskDraft.title.trim()) return;
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      await api(`/api/v1/mentor/mentees/${selected}/tasks`, {
        method: 'POST',
        body: { title: taskDraft.title, description: taskDraft.description, dueAt: null },
      });
      setTaskDraft({ title: '', description: '' });
      data.setNotice('Practice task assigned.');
      const refreshed = await api<Progress>(`/api/v1/mentor/mentees/${selected}/progress`).catch(() => null);
      if (refreshed) data.setProgress(refreshed);
      void data.load();
    } catch (cause) {
      data.setError(describeError(cause, 'The task could not be assigned.'));
    } finally { data.setBusy(false); }
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      await api(`/api/v1/mentor/mentees/${selected}/reviews`, {
        method: 'POST',
        body: { decision: reviewDraft.decision, summary: reviewDraft.summary, comments: [] },
      });
      setReviewDraft({ decision: 'approved', summary: '' });
      data.setNotice('Resume review submitted.');
      void data.load();
    } catch (cause) {
      data.setError(describeError(cause, 'The review could not be submitted.'));
    } finally { data.setBusy(false); }
  }

  const selectedMentee = mentees.find((mentee) => mentee.id === selected) ?? null;

  return (
    <div className="ui-grid ui-grid--narrow">
      <Panel title="Choose a mentee" kicker={`${mentees.length} assigned`}>
        <div className="ui-stack" style={{ gap: 8 }}>
          {mentees.map((mentee) => (
            <button
              key={mentee.id}
              className="mentee-pick"
              aria-pressed={selected === mentee.id}
              onClick={() => data.setSelected(mentee.id)}
              type="button"
            >
              <span className="avatar" style={{ width: 30, height: 30, fontSize: 11 }}>{mentee.name.slice(0, 2).toUpperCase()}</span>
              <span style={{ flex: 1, textAlign: 'left' }}>
                <strong style={{ display: 'block', fontSize: 'var(--text-sm)' }}>{mentee.name}</strong>
                <small style={{ fontSize: 'var(--text-xs)', opacity: 0.75 }}>{mentee.resume_score !== null ? `Resume ${Math.round(mentee.resume_score)}%` : 'No resume yet'}</small>
              </span>
              {!mentee.last_review && <span className="ui-chip ui-chip--accent" style={{ fontSize: 10 }}>Review</span>}
            </button>
          ))}
        </div>
      </Panel>

      <div className="ui-stack" style={{ gap: 18 }}>
        {selectedMentee && (
          <>
            <Panel title={selectedMentee.name} kicker={selectedMentee.focus || 'Mentee'} description={`${selectedMentee.branch ?? 'Branch not set'} · CGPA ${selectedMentee.cgpa ?? '—'} · ${selectedMentee.streak ?? 0}-day streak`}>
              {progress && (
                <div className="ui-grid ui-grid--3">
                  <div><div className="ui-progress-label"><span>Roadmap</span><span>{progress.progress.roadmapPercent}%</span></div><Meter value={progress.progress.roadmapPercent} /></div>
                  <div><div className="ui-progress-label"><span>Interviews</span><span>{progress.interviews.length}</span></div><Meter value={Math.min(100, progress.interviews.length * 20)} accent /></div>
                  <div><div className="ui-progress-label"><span>Applications</span><span>{progress.applications.length}</span></div><Meter value={Math.min(100, progress.applications.length * 10)} /></div>
                </div>
              )}
            </Panel>

            {tab === 'Mentees' && (
              <>
                <Panel title="Resume review" kicker="Give clear, actionable feedback">
                  <form className="ui-stack" style={{ gap: 12 }} onSubmit={submitReview}>
                    <div className="ui-inline" style={{ gap: 8 }}>
                      {(['approved', 'needs_work', 'flagged'] as const).map((decision) => (
                        <button key={decision} className={`ui-btn ui-btn--sm ${reviewDraft.decision === decision ? 'ui-btn--primary' : 'ui-btn--ghost'}`} onClick={() => setReviewDraft({ ...reviewDraft, decision })} type="button">
                          {decision === 'approved' ? <CheckCircle2 size={13} /> : <ClipboardList size={13} />} {decision.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                    <textarea className="ui-textarea" rows={3} onChange={(event) => setReviewDraft({ ...reviewDraft, summary: event.target.value })} placeholder="What is strong, what to fix, one concrete next step" value={reviewDraft.summary} />
                    <button className="ui-btn ui-btn--primary" disabled={data.busy || !reviewDraft.summary.trim()} type="submit"><Send size={14} /> Submit review</button>
                  </form>
                </Panel>

                <Panel title="Assign a practice task" kicker="Nudge toward the next gap">
                  <form className="ui-stack" style={{ gap: 12 }} onSubmit={assignTask}>
                    <input className="ui-input" onChange={(event) => setTaskDraft({ ...taskDraft, title: event.target.value })} placeholder="Task title" value={taskDraft.title} />
                    <textarea className="ui-textarea" rows={2} onChange={(event) => setTaskDraft({ ...taskDraft, description: event.target.value })} placeholder="What exactly should they do?" value={taskDraft.description} />
                    <button className="ui-btn ui-btn--primary" disabled={data.busy || !taskDraft.title.trim()} type="submit"><HeartHandshake size={14} /> Assign task</button>
                  </form>
                </Panel>

                {progress && progress.tasks.length > 0 && (
                  <Panel title="Open roadmap tasks" kicker="Their plan">
                    <ul className="ui-list">
                      {progress.tasks.filter((task) => !task.completed_at).slice(0, 6).map((task) => (
                        <li key={task.id}><span className="ui-chip">W{task.week_number}</span><span style={{ flex: 1 }}>{task.title}</span>{task.due_at && <small className="ui-muted">due {formatDate(task.due_at)}</small>}</li>
                      ))}
                    </ul>
                  </Panel>
                )}
              </>
            )}

            <Panel title="Feedback thread" kicker="Visible to your mentee">
              <form className="ui-stack" style={{ gap: 10, marginBottom: 16 }} onSubmit={sendFeedback}>
                <div className="ui-inline" style={{ gap: 4 }}>
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button key={value} onClick={() => setRating(value)} type="button" style={{ background: 'none', border: 0, cursor: 'pointer', fontSize: 20, color: value <= rating ? 'var(--accent)' : 'var(--border-strong)' }} aria-label={`${value} stars`}>★</button>
                  ))}
                </div>
                <textarea className="ui-textarea" rows={2} onChange={(event) => setFeedbackDraft(event.target.value)} placeholder="Share encouragement and one specific next step" value={feedbackDraft} />
                <button className="ui-btn ui-btn--primary" disabled={data.busy || !feedbackDraft.trim()} type="submit"><Send size={14} /> Send feedback</button>
              </form>
              {feedback.length === 0 ? <p className="ui-muted" style={{ fontSize: 'var(--text-sm)' }}>No feedback yet.</p> : (
                <div className="ui-stack" style={{ gap: 10 }}>
                  {feedback.map((item) => (
                    <div className="ui-panel" key={item.id} style={{ padding: 14, borderRadius: 12 }}>
                      <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
                        <strong style={{ fontSize: 'var(--text-sm)' }}>{item.rating ? '★'.repeat(item.rating) : 'Feedback'}</strong>
                        <small className="ui-muted">{timeAgo(item.created_at)}</small>
                      </div>
                      <p style={{ margin: '6px 0 0', fontSize: 'var(--text-sm)' }}>{item.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </>
        )}
        {!selectedMentee && <Empty title="Select a mentee">Choose someone from the list to review their progress.</Empty>}
      </div>
    </div>
  );
}

/* ── Review queue ─────────────────────────────────────────────────────── */

function MentorReviewQueue({ data, navigate }: { data: MentorData; navigate: (section: string) => void }) {
  const pending = pendingOf(data.mentees);
  return (
    <Panel title="Awaiting review" kicker={`${pending.length} mentees`} description="These mentees have not received a review from you yet.">
      {pending.length === 0 ? <Empty title="All caught up 🎉">Every mentee has a review. Check the feedback thread for follow-ups.</Empty> : (
        <div className="ui-grid ui-grid--2">
          {pending.map((mentee) => (
            <div className="ui-panel" key={mentee.id} style={{ padding: 18 }}>
              <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
                <div><strong>{mentee.name}</strong><div className="ui-muted" style={{ fontSize: 'var(--text-xs)' }}>{mentee.focus || 'Mentee'} · {mentee.branch ?? '—'}</div></div>
                <span className="ui-chip ui-chip--accent">Needs review</span>
              </div>
              <div className="ui-inline" style={{ marginTop: 10 }}>
                <span className="ui-chip">Resume {mentee.resume_score !== null ? `${Math.round(mentee.resume_score)}%` : '—'}</span>
                <span className="ui-chip">Roadmap {mentee.tasks_done}/{mentee.tasks_total}</span>
              </div>
              <button className="ui-btn ui-btn--primary ui-btn--sm" style={{ marginTop: 12 }} onClick={() => { data.setSelected(mentee.id); navigate('Mentees'); }} type="button">Start review</button>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ── Console ──────────────────────────────────────────────────────────── */

export default function MentorConsole({ user, accessToken: _token, onSignOut }: { user: SessionUser; accessToken: string; onSignOut: () => void }) {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const data = useMentorData();
  const navigate = useCallback((section: string) => { routerNavigate(ROUTES.pathFor(section)); }, [routerNavigate]);

  const selectedMentee = data.mentees.find((mentee) => mentee.id === data.selected) ?? null;
  const pending = pendingOf(data.mentees);

  const nav: NavItem[] = ROUTES.navItems((section) => {
    switch (section.name) {
      case 'Overview': return { icon: <LayoutDashboard size={18} /> };
      case 'Mentees': return { icon: <Users size={18} />, badge: data.mentees.length };
      case 'Review queue': return { icon: <ClipboardList size={18} />, badge: pending.length };
      case 'Feedback': return { icon: <MessageSquare size={18} /> };
      default: return { icon: <LayoutDashboard size={18} /> };
    }
  });

  if (data.loading && data.mentees.length === 0) {
    return <ConsoleShell activePath={location.pathname} nav={nav} onSignOut={onSignOut} productName="placeprep.ai" subtitle="Mentor workspace" user={user} workspaceName="Mentor space">
      <Loading label="Loading your mentees" />
    </ConsoleShell>;
  }

  return (
    <ConsoleShell
      activePath={location.pathname} nav={nav} onSignOut={onSignOut}
      productName="placeprep.ai" subtitle="Guide your mentees to interview readiness" user={user} workspaceName="Mentor space"
      headerActions={selectedMentee ? <span className="ui-chip ui-chip--brand">{selectedMentee.name}</span> : undefined}
    >
      {data.error && <Alert tone="error" title="Something went wrong" onRetry={() => { void data.load(); }}>{data.error}</Alert>}
      {data.notice && <Alert tone="success">{data.notice}</Alert>}

      <Routes>
        <Route index element={<MentorOverview data={data} navigate={navigate} />} />
        <Route path="mentees" element={<MentorWorkspace data={data} tab="Mentees" />} />
        <Route path="reviews" element={<MentorReviewQueue data={data} navigate={navigate} />} />
        <Route path="feedback" element={<MentorWorkspace data={data} tab="Feedback" />} />
        <Route path="*" element={<NotFound pathname={location.pathname} role={user.roles?.[0]} isSignedIn />} />
      </Routes>
    </ConsoleShell>
  );
}
