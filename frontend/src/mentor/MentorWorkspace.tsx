import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Flag,
  LoaderCircle,
  MessageSquare,
  RefreshCw,
  Star,
  Users,
} from 'lucide-react';
import { apiRequest, formatDate, formatDateTime, titleCase } from '../shared/api';

type Mentee = {
  id: string; name: string; email: string; assignment_id: string; focus: string; status: string;
  cgpa: number | null; branch: string | null; graduation_year: number | null;
  institution: string | null; resume_score: number | null; last_review: string | null;
};
type MenteeDetail = {
  mentee: { id: string; name: string; email: string; cgpa: number | null; branch: string | null; institution: string | null; batch: string | null };
  resumes: Array<{
    id: string; title: string; version_number: number; original_filename: string;
    overall_score: number | null; verdict: string | null; created_at: string;
    issues: Array<{ severity: string; issue: string; fix: string }> | null;
  }>;
  reviews: Array<{ id: string; decision: string; summary: string; comments: Array<{ section: string; note: string }>; created_at: string }>;
};
type Interview = {
  id: string; interview_type: string; mode: string; status: string;
  started_at: string; finished_at: string | null; candidate: string;
  ai_score: number | null; human_score: number | null;
};

type Tab = 'mentees' | 'interviews';

const decisionTone: Record<string, string> = { approved: 'mint', needs_work: 'peach', flagged: 'critical' };

export default function MentorWorkspace({ accessToken }: { accessToken: string }) {
  const [tab, setTab] = useState<Tab>('mentees');
  const [mentees, setMentees] = useState<Mentee[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<MenteeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Review form
  const [decision, setDecision] = useState<'approved' | 'needs_work' | 'flagged'>('approved');
  const [summary, setSummary] = useState('');
  const [comment, setComment] = useState('');
  // Task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  // Evaluation form
  const [evalSessionId, setEvalSessionId] = useState<string | null>(null);
  const [evalScore, setEvalScore] = useState('70');
  const [evalRecommendation, setEvalRecommendation] = useState<'likely' | 'borderline' | 'unlikely'>('borderline');
  const [evalNotes, setEvalNotes] = useState('');

  async function loadMentees() {
    setLoading(true);
    setError('');
    try {
      const [menteeResult, interviewResult] = await Promise.all([
        apiRequest<{ mentees: Mentee[] }>('/api/v1/mentor/mentees', accessToken),
        apiRequest<{ interviews: Interview[] }>('/api/v1/mentor/interviews', accessToken),
      ]);
      setMentees(menteeResult.mentees ?? []);
      setInterviews(interviewResult.interviews ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The mentor workspace could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadMentees(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [accessToken]);

  async function openMentee(id: string) {
    setSelectedId(id);
    setDetailLoading(true);
    setDetail(null);
    setError('');
    setNotice('');
    try {
      const result = await apiRequest<MenteeDetail>(`/api/v1/mentor/mentees/${id}`, accessToken);
      setDetail(result);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'This mentee could not be loaded.');
    } finally {
      setDetailLoading(false);
    }
  }

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/mentor/mentees/${selectedId}/reviews`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          resumeId: detail?.resumes[0]?.id ?? null,
          decision,
          summary,
          comments: comment.trim() ? [{ section: 'general', note: comment.trim() }] : [],
        }),
      });
      setSummary('');
      setComment('');
      setNotice('Review saved and the mentee was notified.');
      await openMentee(selectedId);
      await loadMentees();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The review could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function submitTask(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedId || !taskTitle.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/mentor/mentees/${selectedId}/tasks`, accessToken, {
        method: 'POST',
        body: JSON.stringify({ title: taskTitle.trim(), description: taskDescription.trim() }),
      });
      setTaskTitle('');
      setTaskDescription('');
      setNotice('Practice task assigned.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The task could not be assigned.');
    } finally {
      setBusy(false);
    }
  }

  async function submitEvaluation(event: React.FormEvent) {
    event.preventDefault();
    if (!evalSessionId) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/mentor/interviews/${evalSessionId}/evaluation`, accessToken, {
        method: 'POST',
        body: JSON.stringify({
          overallScore: Number(evalScore),
          rubric: {},
          strengths: [],
          improvements: [],
          shortlistRecommendation: evalRecommendation,
          notes: evalNotes,
        }),
      });
      setEvalSessionId(null);
      setEvalNotes('');
      setNotice('Human evaluation saved alongside the AI score.');
      await loadMentees();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The evaluation could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  const pendingCount = mentees.filter((mentee) => !mentee.last_review).length;

  return (
    <section className="role-workspace">
      <div className="resume-page-heading">
        <div>
          <div className="section-kicker">MENTOR REVIEW DESK</div>
          <h1>Guide the candidates assigned to you.</h1>
          <p>You can only see mentees explicitly assigned to you. Human review sits beside the automated analysis; it never replaces it.</p>
        </div>
        <button className="date-button" onClick={() => { void loadMentees(); }} type="button"><RefreshCw size={15} /> Refresh</button>
      </div>

      {error && <div className="resume-error" role="alert">{error}</div>}
      {notice && !error && (
        <div className="role-notice" role="status">
          <CheckCircle2 size={15} /> {notice}
          <button className="text-link" onClick={() => setNotice('')} type="button">Dismiss</button>
        </div>
      )}

      <section className="metrics-grid" aria-label="Mentor summary">
        <article className="metric-card">
          <div className="metric-head"><span>ACTIVE MENTEES</span><span className="metric-icon"><Users size={16} /></span></div>
          <div className="score-line"><strong>{mentees.filter((mentee) => mentee.status === 'active').length}</strong></div>
          <div className="metric-foot"><span>Assigned to you</span></div>
        </article>
        <article className="metric-card">
          <div className="metric-head"><span>PENDING REVIEWS</span><span className="metric-icon"><ClipboardCheck size={16} /></span></div>
          <div className="score-line"><strong>{pendingCount}</strong></div>
          <div className="metric-foot"><span>No review recorded yet</span></div>
        </article>
        <article className="metric-card">
          <div className="metric-head"><span>INTERVIEWS TO SCORE</span><span className="metric-icon"><Star size={16} /></span></div>
          <div className="score-line"><strong>{interviews.filter((entry) => entry.human_score === null).length}</strong></div>
          <div className="metric-foot"><span>Finished sessions</span></div>
        </article>
      </section>

      <nav className="role-tabs" aria-label="Mentor sections">
        <button className={`role-tab ${tab === 'mentees' ? 'role-tab-active' : ''}`} onClick={() => setTab('mentees')} type="button">Mentees<span className="role-tab-count">{mentees.length}</span></button>
        <button className={`role-tab ${tab === 'interviews' ? 'role-tab-active' : ''}`} onClick={() => setTab('interviews')} type="button">Interview evaluation<span className="role-tab-count">{interviews.length}</span></button>
      </nav>

      {loading ? (
        <div className="workspace-loading"><LoaderCircle className="spinner" size={18} />Loading your mentees</div>
      ) : tab === 'mentees' ? (
        <div className="role-grid-2 role-grid-mentor">
          <section className="panel">
            <div className="section-heading"><div><div className="section-kicker">YOUR MENTEES</div><h2>Review queue</h2></div></div>
            {mentees.length ? (
              <div className="role-select-list">
                {mentees.map((mentee) => (
                  <button
                    className={`role-select-row ${selectedId === mentee.id ? 'role-select-row-active' : ''}`}
                    key={mentee.id}
                    onClick={() => { void openMentee(mentee.id); }}
                    type="button"
                  >
                    <span className="avatar">{mentee.name.slice(0, 2).toUpperCase()}</span>
                    <span className="role-select-copy">
                      <strong>{mentee.name}</strong>
                      <small>{mentee.branch ?? 'No branch'} · {mentee.institution ?? 'No institution'}</small>
                    </span>
                    {mentee.last_review
                      ? <span className={`match-pill ${decisionTone[mentee.last_review] ?? 'blue'}`}>{titleCase(mentee.last_review)}</span>
                      : <span className="match-pill peach">Pending</span>}
                  </button>
                ))}
              </div>
            ) : <p className="resume-empty">No mentees assigned yet. An administrator or the placement team assigns mentees to you.</p>}
          </section>

          <section className="panel">
            {detailLoading ? (
              <div className="workspace-loading"><LoaderCircle className="spinner" size={18} />Loading mentee</div>
            ) : detail ? (
              <>
                <div className="section-heading">
                  <div><div className="section-kicker">MENTEE</div><h2>{detail.mentee.name}</h2></div>
                  <span className="action-counter">{detail.mentee.cgpa ?? '—'} CGPA</span>
                </div>
                <p className="role-hint">{detail.mentee.email} · {detail.mentee.batch ?? 'No batch'} · {detail.mentee.institution ?? 'No institution'}</p>

                <div className="role-subsection">
                  <div className="section-kicker">RESUMES</div>
                  {detail.resumes.length ? detail.resumes.map((resume) => (
                    <article className="role-resume-card" key={resume.id}>
                      <div className="role-card-top">
                        <strong><FileText size={14} /> {resume.title} · v{resume.version_number}</strong>
                        <span className="match-pill blue">{resume.overall_score === null ? 'Not analyzed' : `${Math.round(resume.overall_score)}/100`}</span>
                      </div>
                      <p className="role-card-sub">{resume.verdict ?? 'No verdict yet'} · {formatDate(resume.created_at)}</p>
                      {(resume.issues ?? []).length > 0 && (
                        <ul className="role-issue-list">
                          {resume.issues!.slice(0, 4).map((issue, index) => (
                            <li key={`${resume.id}-${index}`}>
                              <span className={`role-severity role-severity-${issue.severity}`}>{titleCase(issue.severity)}</span>
                              {issue.issue}
                            </li>
                          ))}
                        </ul>
                      )}
                    </article>
                  )) : <p className="resume-empty">This mentee has not uploaded a resume yet.</p>}
                </div>

                <div className="role-subsection">
                  <div className="section-kicker">PREVIOUS REVIEWS</div>
                  {detail.reviews.length ? detail.reviews.map((review) => (
                    <article className="role-review" key={review.id}>
                      <div className="role-card-top">
                        <strong><MessageSquare size={14} /> {titleCase(review.decision)}</strong>
                        <span className="role-muted">{formatDateTime(review.created_at)}</span>
                      </div>
                      {review.summary && <p>{review.summary}</p>}
                      {(review.comments ?? []).map((entry, index) => (
                        <p className="role-hint" key={`${review.id}-${index}`}>{entry.section}: {entry.note}</p>
                      ))}
                    </article>
                  )) : <p className="resume-empty">No review recorded yet.</p>}
                </div>

                <form className="role-form role-subsection" onSubmit={submitReview}>
                  <div className="section-kicker">ADD REVIEW</div>
                  <label>Decision
                    <select onChange={(event) => setDecision(event.target.value as typeof decision)} value={decision}>
                      <option value="approved">Approved</option>
                      <option value="needs_work">Needs work</option>
                      <option value="flagged">Flagged</option>
                    </select>
                  </label>
                  <label>Summary<textarea className="role-textarea" onChange={(event) => setSummary(event.target.value)} placeholder="What should this candidate fix first?" value={summary} /></label>
                  <label>Inline note<input onChange={(event) => setComment(event.target.value)} placeholder="e.g. Quantify the impact in project 2" value={comment} /></label>
                  <button className="practice-button" disabled={busy} type="submit">{busy ? <LoaderCircle className="spinner" size={15} /> : null} Save review</button>
                </form>

                <form className="role-form role-subsection" onSubmit={submitTask}>
                  <div className="section-kicker">ASSIGN PRACTICE TASK</div>
                  <label>Task title<input onChange={(event) => setTaskTitle(event.target.value)} placeholder="Practice 5 SQL window-function problems" required value={taskTitle} /></label>
                  <label>Details<input onChange={(event) => setTaskDescription(event.target.value)} placeholder="Optional context" value={taskDescription} /></label>
                  <button className="practice-button" disabled={busy || !taskTitle.trim()} type="submit">Assign task</button>
                </form>
              </>
            ) : <p className="resume-empty">Select a mentee to review their resume and record feedback.</p>}
          </section>
        </div>
      ) : (
        <section className="panel">
          <div className="section-heading"><div><div className="section-kicker">HUMAN EVALUATION</div><h2>Score finished interviews</h2></div></div>
          {interviews.length ? (
            <div className="role-table-wrap">
              <table className="role-table">
                <thead><tr><th>Candidate</th><th>Type</th><th>Mode</th><th>AI score</th><th>Your score</th><th /></tr></thead>
                <tbody>
                  {interviews.map((interview) => (
                    <tr key={interview.id}>
                      <td>{interview.candidate}</td>
                      <td>{titleCase(interview.interview_type)}</td>
                      <td>{titleCase(interview.mode)}</td>
                      <td>{interview.ai_score === null ? '—' : Math.round(interview.ai_score)}</td>
                      <td>{interview.human_score === null ? <span className="role-muted">Not scored</span> : Math.round(interview.human_score)}</td>
                      <td>
                        <button className="text-link" onClick={() => setEvalSessionId(interview.id)} type="button">
                          {interview.human_score === null ? 'Evaluate' : 'Update'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="resume-empty">No finished interviews from your mentees yet.</p>}

          {evalSessionId && (
            <form className="role-form role-subsection" onSubmit={submitEvaluation}>
              <div className="section-kicker">YOUR EVALUATION</div>
              <label>Overall score (0-100)<input max={100} min={0} onChange={(event) => setEvalScore(event.target.value)} type="number" value={evalScore} /></label>
              <label>Shortlist recommendation
                <select onChange={(event) => setEvalRecommendation(event.target.value as typeof evalRecommendation)} value={evalRecommendation}>
                  <option value="likely">Likely</option>
                  <option value="borderline">Borderline</option>
                  <option value="unlikely">Unlikely</option>
                </select>
              </label>
              <label>Notes<textarea className="role-textarea" onChange={(event) => setEvalNotes(event.target.value)} value={evalNotes} /></label>
              <div className="role-form-actions">
                <button className="text-link" onClick={() => setEvalSessionId(null)} type="button">Cancel</button>
                <button className="practice-button" disabled={busy} type="submit">{busy ? <LoaderCircle className="spinner" size={15} /> : null} Save evaluation</button>
              </div>
            </form>
          )}

          <p className="role-hint"><Flag size={13} /> Human and AI scores are stored separately so an override is always visible.</p>
        </section>
      )}
    </section>
  );
}
