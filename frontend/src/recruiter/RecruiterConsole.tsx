import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import type { SessionUser } from '../shared/session';
import { api, describeError } from '../shared/client';
import { Alert, ConsoleShell, Empty, Loading, Meter, Panel, type NavItem } from '../shared/ui';
import { createSectionRouting } from '../shared/sections';
import NotFound from '../shared/NotFound';

import {
  BarChart3, BriefcaseBusiness, Building2, ChevronRight, LayoutDashboard, LoaderCircle, Plus, Users, X,
} from 'lucide-react';

/* ── shared types ─────────────────────────────────────────────────────── */

type Company = { id: string; name: string; member_role: string; job_count: number };
type RecruiterJob = {
  id: string; company_id: string; company_name: string; role_id: string | null; title: string; description: string;
  required_skills: string[]; minimum_cgpa: number | null; eligible_branches: string[]; graduation_years: number[];
  location: string | null; package_min: number | null; package_max: number | null; deadline: string | null; rounds: string[];
  status: 'draft' | 'open' | 'closed'; blind_screening: boolean; experience_level: 'any' | 'freshers' | 'experienced';
  industry: string | null; employment_type: string; seniority: string; openings: number; work_mode: string;
  min_experience_months: number; max_experience_months: number | null;
  applicant_count?: number; shortlisted_count?: number;
};
type Role = { id: string; name: string; industry?: string };
type Applicant = {
  applicationId: string; status: string; stage: string; appliedAt: string; matchScore: number | null;
  resume: { filename: string } | null; name?: string; email?: string; institution?: string | null;
  interviewScore: number | null; bestTestScore: number | null;
};
type ApplicantDetail = {
  application: Record<string, unknown>;
  candidate?: Record<string, unknown>;
  notes?: Array<Record<string, unknown>>;
};
type Overview = {
  jobs: { total: number; open: number; draft: number; seats: number };
  funnel: Array<{ stage: string; count: number; percent: number }>;
  totalApplicants: number;
  recentApplications: Array<{ id: string; stage: string; applied_at: string; candidate_name: string; title: string }>;
};

type JobFormState = {
  roleId: string; title: string; description: string; requiredSkills: string; minimumCgpa: string; eligibleBranches: string;
  graduationYears: string; location: string; packageMin: string; packageMax: string; deadline: string; rounds: string;
  status: 'draft' | 'open' | 'closed'; blindScreening: boolean; experienceLevel: 'any' | 'freshers' | 'experienced';
  industry: string; employmentType: string; seniority: string; openings: string; workMode: string;
  minExperienceMonths: string; maxExperienceMonths: string;
};

const emptyForm: JobFormState = {
  roleId: '', title: '', description: '', requiredSkills: '', minimumCgpa: '', eligibleBranches: '', graduationYears: '',
  location: '', packageMin: '', packageMax: '', deadline: '', rounds: '', status: 'draft', blindScreening: false,
  experienceLevel: 'any', industry: '', employmentType: 'full_time', seniority: 'entry', openings: '1',
  workMode: 'onsite', minExperienceMonths: '0', maxExperienceMonths: '',
};

/**
 * URL contract for the recruiter space. Every screen is a real route, so the
 * sidebar is a list of `<NavLink>`s and back/forward/refresh all work.
 *   /recruiter              Overview
 *   /recruiter/jobs         My jobs
 *   /recruiter/jobs/new     Post a job
 *   /recruiter/applicants   Applicants
 *   /recruiter/analytics    Analytics
 *   /recruiter/companies    Companies
 */
const ROUTES = createSectionRouting('/recruiter', [
  { name: 'Overview', label: 'Overview', end: true },
  { name: 'Jobs', slug: 'jobs', label: 'My jobs' },
  { name: 'Post a job', slug: 'jobs/new' },
  { name: 'Applicants', slug: 'applicants' },
  { name: 'Analytics', slug: 'analytics' },
  { name: 'Companies', slug: 'companies' },
]);

/** Data + actions every recruiter screen needs, loaded once by the shell. */
type RecruiterContext = ReturnType<typeof useRecruiterData> & {
  /** Open the applicant drawer for one application. */
  setDetail: (applicationId: string) => void;
};

function useRecruiterData() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [jobs, setJobs] = useState<RecruiterJob[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [applicants, setApplicants] = useState<Record<string, Applicant[]>>({});
  const [openJob, setOpenJob] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [companyResult, jobResult, roleResult, overviewResult] = await Promise.all([
        api<{ companies: Company[] }>('/api/v1/recruiter/companies'),
        api<{ jobs: RecruiterJob[] }>('/api/v1/recruiter/jobs'),
        api<{ roles: Role[] }>('/api/v1/roles'),
        api<Overview>('/api/v1/recruiter/overview').catch(() => null),
      ]);
      setCompanies(companyResult.companies ?? []);
      setJobs(jobResult.jobs ?? []);
      setRoles(roleResult.roles ?? []);
      setOverview(overviewResult);
    } catch (cause) {
      setError(describeError(cause, 'Recruiter data could not be loaded.'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadApplicants = useCallback(async (job: RecruiterJob) => {
    setOpenJob(job.id);
    if (applicants[job.id]) return;
    try {
      const result = await api<{ applicants: Applicant[] }>(`/api/v1/recruiter/jobs/${job.id}/applicants?pageSize=50`);
      setApplicants((current) => ({ ...current, [job.id]: result.applicants ?? [] }));
    } catch (cause) {
      setError(describeError(cause, 'Applicants could not be loaded.'));
    }
  }, [applicants]);

  const decide = useCallback(async (applicationId: string, jobId: string, stage: 'screening' | 'shortlisted' | 'interview' | 'offer' | 'hired' | 'rejected') => {
    try {
      await api(`/api/v1/applications/${applicationId}/decision`, { method: 'POST', body: { stage } });
      setApplicants((current) => ({
        ...current,
        [jobId]: (current[jobId] ?? []).map((item) => item.applicationId === applicationId ? { ...item, stage, status: stage } : item),
      }));
    } catch (cause) {
      setError(describeError(cause, 'That decision could not be saved.'));
    }
  }, []);

  return { companies, roles, jobs, overview, applicants, openJob, loading, error, setError, load, loadApplicants, decide };
}

function csv(value: string) {
  return value.split(',').map((item) => item.trim()).filter(Boolean);
}
function toNumberOrNull(value: string) {
  if (!value.trim()) return null;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

/* ── Job form ─────────────────────────────────────────────────────────── */

function JobForm({ companies, roles, editing, onSaved, onCancel }: {
  companies: Company[]; roles: Role[]; editing: RecruiterJob | null;
  onSaved: () => void; onCancel: () => void;
}) {
  const [companyId, setCompanyId] = useState(companies[0]?.id ?? '');
  const [form, setForm] = useState<JobFormState>({ ...emptyForm, roleId: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (editing) {
      setCompanyId(editing.company_id);
      setForm({
        roleId: editing.role_id ?? '', title: editing.title, description: editing.description,
        requiredSkills: editing.required_skills.join(', '), minimumCgpa: editing.minimum_cgpa?.toString() ?? '',
        eligibleBranches: editing.eligible_branches.join(', '), graduationYears: editing.graduation_years.join(', '),
        location: editing.location ?? '', packageMin: editing.package_min?.toString() ?? '', packageMax: editing.package_max?.toString() ?? '',
        deadline: editing.deadline ? new Date(editing.deadline).toISOString().slice(0, 16) : '', rounds: editing.rounds.join(', '),
        status: editing.status, blindScreening: editing.blind_screening,
        experienceLevel: editing.experience_level, industry: editing.industry ?? '',
        employmentType: editing.employment_type, seniority: editing.seniority, openings: String(editing.openings),
        workMode: editing.work_mode, minExperienceMonths: String(editing.min_experience_months ?? 0),
        maxExperienceMonths: editing.max_experience_months?.toString() ?? '',
      });
    } else {
      setForm({ ...emptyForm });
    }
  }, [editing, companyId]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(''); setNotice('');
    try {
      const payload = {
        roleId: form.roleId || null,
        title: form.title,
        description: form.description,
        requiredSkills: csv(form.requiredSkills),
        minimumCgpa: toNumberOrNull(form.minimumCgpa),
        eligibleBranches: csv(form.eligibleBranches),
        graduationYears: csv(form.graduationYears).map(Number).filter((value) => Number.isInteger(value)),
        location: form.location.trim() || null,
        packageMin: toNumberOrNull(form.packageMin),
        packageMax: toNumberOrNull(form.packageMax),
        deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
        rounds: csv(form.rounds),
        status: form.status,
        blindScreening: form.blindScreening,
        experienceLevel: form.experienceLevel,
        industry: form.industry.trim() || null,
        employmentType: form.employmentType,
        seniority: form.seniority,
        openings: Number(form.openings) || 1,
        workMode: form.workMode,
        minExperienceMonths: Number(form.minExperienceMonths) || 0,
        maxExperienceMonths: toNumberOrNull(form.maxExperienceMonths),
      };
      if (editing) {
        await api(`/api/v1/recruiter/jobs/${editing.id}`, { method: 'PATCH', body: payload });
      } else {
        await api('/api/v1/recruiter/jobs', { method: 'POST', body: { ...payload, companyId } });
      }
      setNotice(editing ? 'Job updated.' : 'Job created.');
      onSaved();
    } catch (cause) {
      setError(describeError(cause, 'The job could not be saved.'));
    } finally {
      setBusy(false);
    }
  }

  if (!companies.length) return <Empty title="No company linked">Ask a platform admin to add your recruiter account to a company before posting jobs.</Empty>;

  return (
    <form className="ui-stack" style={{ gap: 12 }} onSubmit={submit}>
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {!editing && (
        <label className="ui-field"><label>Company</label>
          <select className="ui-select" onChange={(event) => setCompanyId(event.target.value)} value={companyId}>
            {companies.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}
          </select>
        </label>
      )}
      <div className="ui-grid ui-grid--2">
        <label className="ui-field"><label>Career field (role)</label>
          <select className="ui-select" onChange={(event) => setForm({ ...form, roleId: event.target.value })} value={form.roleId}>
            <option value="">General opening</option>
            {roles.map((role) => <option key={role.id} value={role.id}>{role.name}{role.industry ? ` · ${role.industry}` : ''}</option>)}
          </select>
        </label>
        <label className="ui-field"><label>Industry (free text allowed)</label>
          <input className="ui-input" onChange={(event) => setForm({ ...form, industry: event.target.value })} placeholder="e.g. Fintech, Healthcare, Design" value={form.industry} />
        </label>
      </div>
      <label className="ui-field"><label>Job title</label>
        <input className="ui-input" required maxLength={160} onChange={(event) => setForm({ ...form, title: event.target.value })} value={form.title} />
      </label>
      <label className="ui-field"><label>Description</label>
        <textarea className="ui-textarea" rows={4} required maxLength={20000} onChange={(event) => setForm({ ...form, description: event.target.value })} value={form.description} />
      </label>
      <label className="ui-field"><label>Required skills (comma separated)</label>
        <input className="ui-input" onChange={(event) => setForm({ ...form, requiredSkills: event.target.value })} placeholder="SQL, Python, Communication" value={form.requiredSkills} />
      </label>
      <div className="ui-grid ui-grid--3">
        <label className="ui-field"><label>Experience level</label>
          <select className="ui-select" onChange={(event) => setForm({ ...form, experienceLevel: event.target.value as typeof form.experienceLevel })} value={form.experienceLevel}>
            <option value="any">Freshers & experienced</option><option value="freshers">Freshers</option><option value="experienced">Experienced</option>
          </select>
        </label>
        <label className="ui-field"><label>Employment type</label>
          <select className="ui-select" onChange={(event) => setForm({ ...form, employmentType: event.target.value })} value={form.employmentType}>
            <option value="full_time">Full time</option><option value="internship">Internship</option><option value="part_time">Part time</option>
            <option value="contract">Contract</option><option value="apprenticeship">Apprenticeship</option>
          </select>
        </label>
        <label className="ui-field"><label>Seniority</label>
          <select className="ui-select" onChange={(event) => setForm({ ...form, seniority: event.target.value })} value={form.seniority}>
            <option value="intern">Intern</option><option value="entry">Entry</option><option value="associate">Associate</option>
            <option value="mid">Mid</option><option value="senior">Senior</option><option value="lead">Lead</option><option value="manager">Manager</option>
          </select>
        </label>
      </div>
      <div className="ui-grid ui-grid--4">
        <label className="ui-field"><label>Work mode</label>
          <select className="ui-select" onChange={(event) => setForm({ ...form, workMode: event.target.value })} value={form.workMode}>
            <option value="onsite">On-site</option><option value="hybrid">Hybrid</option><option value="remote">Remote</option>
          </select>
        </label>
        <label className="ui-field"><label>Openings</label>
          <input className="ui-input" min={0} type="number" onChange={(event) => setForm({ ...form, openings: event.target.value })} value={form.openings} />
        </label>
        <label className="ui-field"><label>Min. experience (months)</label>
          <input className="ui-input" min={0} type="number" onChange={(event) => setForm({ ...form, minExperienceMonths: event.target.value })} value={form.minExperienceMonths} />
        </label>
        <label className="ui-field"><label>Max. experience (months)</label>
          <input className="ui-input" min={0} type="number" onChange={(event) => setForm({ ...form, maxExperienceMonths: event.target.value })} value={form.maxExperienceMonths} />
        </label>
      </div>
      <div className="ui-grid ui-grid--3">
        <label className="ui-field"><label>Minimum CGPA</label>
          <input className="ui-input" max={10} min={0} step="0.01" type="number" onChange={(event) => setForm({ ...form, minimumCgpa: event.target.value })} value={form.minimumCgpa} />
        </label>
        <label className="ui-field"><label>Package min (₹)</label>
          <input className="ui-input" min={0} type="number" onChange={(event) => setForm({ ...form, packageMin: event.target.value })} value={form.packageMin} />
        </label>
        <label className="ui-field"><label>Package max (₹)</label>
          <input className="ui-input" min={0} type="number" onChange={(event) => setForm({ ...form, packageMax: event.target.value })} value={form.packageMax} />
        </label>
      </div>
      <div className="ui-grid ui-grid--2">
        <label className="ui-field"><label>Location</label>
          <input className="ui-input" onChange={(event) => setForm({ ...form, location: event.target.value })} value={form.location} />
        </label>
        <label className="ui-field"><label>Deadline</label>
          <input className="ui-input" type="datetime-local" onChange={(event) => setForm({ ...form, deadline: event.target.value })} value={form.deadline} />
        </label>
      </div>
      <label className="ui-field"><label>Eligible branches (comma separated)</label>
        <input className="ui-input" placeholder="Computer Science, Information Technology" onChange={(event) => setForm({ ...form, eligibleBranches: event.target.value })} value={form.eligibleBranches} />
      </label>
      <label className="ui-field"><label>Hiring rounds (comma separated)</label>
        <input className="ui-input" onChange={(event) => setForm({ ...form, rounds: event.target.value })} value={form.rounds} />
      </label>
      <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
        <label className="ui-inline" style={{ gap: 6 }}>
          <input checked={form.blindScreening} onChange={(event) => setForm({ ...form, blindScreening: event.target.checked })} type="checkbox" />
          <span style={{ fontSize: 'var(--text-sm)' }}>Blind screening (hide identity until shortlisted)</span>
        </label>
        <select className="ui-select" style={{ width: 140 }} onChange={(event) => setForm({ ...form, status: event.target.value as typeof form.status })} value={form.status}>
          <option value="draft">Draft</option><option value="open">Open</option><option value="closed">Closed</option>
        </select>
      </div>
      <div className="ui-inline">
        <button className="ui-btn ui-btn--primary" disabled={busy} type="submit">
          {busy ? <LoaderCircle className="spinner" size={15} /> : <Plus size={15} />} {editing ? 'Save changes' : 'Create job'}
        </button>
        {editing && <button className="ui-btn ui-btn--ghost" onClick={onCancel} type="button"><X size={14} /> Cancel</button>}
      </div>
    </form>
  );
}

/* ── Screens ──────────────────────────────────────────────────────────── */

function RecruiterOverview({ data }: { data: RecruiterContext }) {
  const { overview } = data;
  if (!overview) return <Empty title="No overview yet">Your pipeline appears once you have an account linked to a company.</Empty>;
  return (
    <>
      <div className="ui-grid ui-grid--4">
        <div className="ui-stat ui-stat--brand"><div className="ui-stat-label">Open roles</div><div className="ui-stat-value">{overview.jobs.open}</div><div className="ui-stat-note">{overview.jobs.draft} drafts · {overview.jobs.seats} seats</div></div>
        <div className="ui-stat"><div className="ui-stat-label">Total applicants</div><div className="ui-stat-value">{overview.totalApplicants}</div><div className="ui-stat-note">Across all your roles</div></div>
        <div className="ui-stat ui-stat--accent"><div className="ui-stat-label">In interview</div><div className="ui-stat-value">{overview.funnel.find((stage) => stage.stage === 'interview')?.count ?? 0}</div><div className="ui-stat-note">Active candidates</div></div>
        <div className="ui-stat ui-stat--dark"><div className="ui-stat-label">Hired</div><div className="ui-stat-value">{overview.funnel.find((stage) => stage.stage === 'hired')?.count ?? 0}</div><div className="ui-stat-note">Great work this cycle</div></div>
      </div>
      <Panel title="Pipeline funnel" kicker="Where candidates sit">
        <div className="ui-stack" style={{ gap: 14 }}>
          {overview.funnel.map((stage) => (
            <div key={stage.stage}>
              <div className="ui-progress-label"><span style={{ textTransform: 'capitalize' }}>{stage.stage}</span><span>{stage.count} ({stage.percent}%)</span></div>
              <Meter value={stage.percent} accent={stage.stage === 'hired'} />
            </div>
          ))}
        </div>
      </Panel>
      <Panel title="Latest applications" kicker="Fresh in">
        {overview.recentApplications.length === 0 ? <Empty title="No applications yet">Candidates will appear here when they apply.</Empty> : (
          <div className="ui-list">
            {overview.recentApplications.map((application) => (
              <div className="ui-list" key={application.id} style={{ padding: 0 }}>
                <li style={{ width: '100%' }}>
                  <strong style={{ flex: 1 }}>{application.candidate_name}</strong>
                  <span className="ui-muted" style={{ fontSize: 'var(--text-xs)' }}>{application.title}</span>
                  <span className="ui-chip">{application.stage}</span>
                </li>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

function RecruiterJobs({ data, navigate }: { data: RecruiterContext; navigate: (section: string, options?: { state?: unknown }) => void }) {
  const { jobs } = data;
  return (
    <Panel title="Your job postings" kicker={`${jobs.length} roles`} description="Open, draft and closed jobs across your companies.">
      {jobs.length === 0 ? <Empty title="No jobs posted yet" action={<button className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => navigate('Post a job')} type="button"><Plus size={14} /> Post your first job</button>}>Create your first opening and it will be live for candidates in your selected field.</Empty> : (
        <div className="ui-list">
          {jobs.map((job) => (
            <div className="ui-list" key={job.id} style={{ padding: 0 }}>
              <li style={{ width: '100%', flexWrap: 'wrap', gap: 12 }}>
                <div style={{ flex: 1, minWidth: 240 }}>
                  <strong>{job.title}</strong>
                  <div className="ui-inline" style={{ gap: 6, marginTop: 6 }}>
                    <span className="ui-chip ui-chip--brand">{job.company_name}</span>
                    <span className="ui-chip">{job.industry || 'General'}</span>
                    <span className={`ui-chip ${job.status === 'open' ? 'ui-chip--brand' : job.status === 'closed' ? 'ui-chip--danger' : ''}`}>{job.status}</span>
                    <span className="ui-chip">{job.experience_level}</span>
                  </div>
                </div>
                <div className="ui-stack" style={{ alignItems: 'flex-end', gap: 4 }}>
                  <span style={{ fontSize: 'var(--text-xs)' }}>{(job.applicant_count ?? 0)} applicants · {job.shortlisted_count ?? 0} shortlisted</span>
                  <div className="ui-inline" style={{ gap: 6 }}>
                    <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => navigate('Post a job', { state: { editJobId: job.id } })} type="button">Edit</button>
                    <button className="ui-btn ui-btn--secondary ui-btn--sm" onClick={() => { navigate('Applicants'); void data.loadApplicants(job); }} type="button"><Users size={14} /> Review</button>
                  </div>
                </div>
              </li>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function RecruiterPostJob({ data, location, navigate }: { data: RecruiterContext; location: ReturnType<typeof useLocation>; navigate: (section: string) => void }) {
  // "Edit" on My jobs arrives through router state, so the edit screen keeps a
  // real URL (/recruiter/jobs/new) and a refresh simply shows a blank form.
  const state = location.state as { editJobId?: string } | null;
  const editing = state?.editJobId ? data.jobs.find((job) => job.id === state.editJobId) ?? null : null;
  return (
    <Panel title={editing ? 'Edit job' : 'Post a new job'} kicker="Reaches every matching candidate">
      <JobForm
        companies={data.companies}
        editing={editing}
        roles={data.roles}
        onCancel={() => navigate('Jobs')}
        onSaved={() => { navigate('Jobs'); void data.load(); }}
      />
    </Panel>
  );
}

function RecruiterApplicants({ data }: { data: RecruiterContext }) {
  const { jobs, applicants, openJob } = data;
  return (
    <Panel title="Applicant pipeline" kicker="Review by fit, tests and interviews" description="Sorted by match score. Move candidates through stages; they are notified automatically.">
      {jobs.length === 0 ? <Empty title="No jobs to review">Post a job to start receiving applications.</Empty> : (
        <div className="ui-stack" style={{ gap: 20 }}>
          {jobs.filter((job) => (job.applicant_count ?? 0) > 0).map((job) => (
            <div key={job.id}>
              <div className="ui-inline" style={{ justifyContent: 'space-between', marginBottom: 8 }}>
                <div><strong>{job.title}</strong><span className="ui-muted" style={{ marginLeft: 8, fontSize: 'var(--text-xs)' }}>{job.company_name}</span></div>
                <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => { void data.loadApplicants(job); }} type="button">{openJob === job.id ? 'Refresh' : 'Load'} <ChevronRight size={13} /></button>
              </div>
              {openJob === job.id && (
                applicants[job.id] === undefined ? <div className="ui-inline ui-muted"><LoaderCircle className="spinner" size={14} /> Loading applicants</div>
                  : applicants[job.id].length === 0 ? <p className="ui-muted">No applicants yet for this role.</p>
                    : <div className="ui-table-wrap"><table className="ui-table">
                      <thead><tr><th>Candidate</th><th>Match</th><th>Tests</th><th>Interview</th><th>Stage</th><th>Actions</th></tr></thead>
                      <tbody>
                        {applicants[job.id].map((applicant) => (
                          <tr key={applicant.applicationId}>
                            <td><strong>{applicant.name ?? 'Anonymous'}</strong><br /><small className="ui-muted">{applicant.email ?? applicant.institution ?? ''}</small></td>
                            <td>{applicant.matchScore !== null ? `${applicant.matchScore}%` : '—'}</td>
                            <td>{applicant.bestTestScore !== null ? `${Math.round(applicant.bestTestScore)}%` : '—'}</td>
                            <td>{applicant.interviewScore !== null ? `${applicant.interviewScore}%` : '—'}</td>
                            <td><span className="ui-chip">{applicant.stage}</span></td>
                            <td>
                              <div className="ui-inline" style={{ gap: 6 }}>
                                <select className="ui-select" style={{ minWidth: 120, padding: '6px 8px', fontSize: 'var(--text-xs)' }} value={applicant.stage} onChange={(event) => { void data.decide(applicant.applicationId, job.id, event.target.value as 'screening'); }}>
                                  {['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'].map((stage) => <option key={stage} value={stage}>{stage}</option>)}
                                </select>
                                <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => data.setDetail(applicant.applicationId)} type="button">Details</button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table></div>
              )}
            </div>
          ))}
          {jobs.every((job) => (job.applicant_count ?? 0) === 0) && <Empty title="No applications yet">Applications will appear here as candidates apply.</Empty>}
        </div>
      )}
    </Panel>
  );
}

function RecruiterAnalytics({ data }: { data: RecruiterContext }) {
  const { overview } = data;
  if (!overview) {
    // The funnel numbers come from /recruiter/overview; if that call failed the
    // page must still say so instead of rendering an empty shell.
    return <Alert tone="warn" title="Analytics unavailable">The pipeline totals could not be loaded right now. Retry in a moment.</Alert>;
  }
  return (
    <>
      <div className="ui-grid ui-grid--3">
        <div className="ui-stat"><div className="ui-stat-label">Conversion to shortlist</div><div className="ui-stat-value">{Math.round(((overview.funnel.find((stage) => stage.stage === 'shortlisted')?.count ?? 0) / Math.max(1, overview.totalApplicants)) * 100)}<small>%</small></div><div className="ui-stat-note">Of all applicants</div></div>
        <div className="ui-stat"><div className="ui-stat-label">Candidates in interview</div><div className="ui-stat-value">{overview.funnel.find((stage) => stage.stage === 'interview')?.count ?? 0}</div><div className="ui-stat-note">Active process</div></div>
        <div className="ui-stat ui-stat--brand"><div className="ui-stat-label">Open seats</div><div className="ui-stat-value">{overview.jobs.seats}</div><div className="ui-stat-note">Across {overview.jobs.open} open roles</div></div>
      </div>
      <Panel title="Stage distribution" kicker="Pipeline health">
        {overview.funnel.map((stage) => (
          <div key={stage.stage} style={{ marginBottom: 14 }}>
            <div className="ui-progress-label"><span style={{ textTransform: 'capitalize' }}>{stage.stage}</span><span>{stage.count}</span></div>
            <Meter value={Math.max(stage.percent, 2)} />
          </div>
        ))}
      </Panel>
    </>
  );
}

function RecruiterCompanies({ data }: { data: RecruiterContext }) {
  const { companies } = data;
  return (
    <Panel title="Your companies" kicker="Memberships">
      {companies.length === 0 ? <Empty title="No companies linked">Ask an admin to link your account to a company.</Empty> : (
        <div className="ui-grid ui-grid--3">
          {companies.map((company) => (
            <div className="company-tile" key={company.id}>
              <div className="company-monogram">{company.name.slice(0, 2).toUpperCase()}</div>
              <div style={{ flex: 1 }}><strong>{company.name}</strong><div className="ui-inline"><span className="ui-chip">{company.member_role}</span><span className="ui-chip">{company.job_count} jobs</span></div></div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

/* ── Console ──────────────────────────────────────────────────────────── */

export default function RecruiterConsole({ user, accessToken: _token, onSignOut }: { user: SessionUser; accessToken: string; onSignOut: () => void }) {
  const location = useLocation();
  const routerNavigate = useNavigate();
  const data = useRecruiterData();
  const [detail, setDetail] = useState<ApplicantDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');

  const navigate = useCallback((section: string, options?: { state?: unknown }) => {
    routerNavigate(ROUTES.pathFor(section), options);
  }, [routerNavigate]);

  async function openDetail(applicationId: string) {
    setDetailLoading(true);
    setDetailError('');
    setDetail(null);
    try {
      const result = await api<ApplicantDetail>(`/api/v1/applications/${applicationId}`);
      setDetail(result);
    } catch (cause) {
      setDetailError(describeError(cause, 'The full application could not be loaded. Ask the placement team for candidate profile access.'));
    } finally { setDetailLoading(false); }
  }

  const ctx: RecruiterContext = { ...data, setDetail: openDetail };

  const nav: NavItem[] = ROUTES.navItems((section) => {
    switch (section.name) {
      case 'Overview': return { icon: <LayoutDashboard size={18} /> };
      case 'Jobs': return { icon: <BriefcaseBusiness size={18} />, badge: data.jobs.length };
      case 'Post a job': return { icon: <Plus size={18} /> };
      case 'Applicants': return { icon: <Users size={18} />, badge: data.overview?.totalApplicants };
      case 'Analytics': return { icon: <BarChart3 size={18} /> };
      case 'Companies': return { icon: <Building2 size={18} /> };
      default: return { icon: <LayoutDashboard size={18} /> };
    }
  });

  const screens: Record<string, React.ReactNode> = {
    Overview: <RecruiterOverview data={ctx} />,
    Jobs: <RecruiterJobs data={ctx} navigate={navigate} />,
    'Post a job': <RecruiterPostJob data={ctx} location={location} navigate={navigate} />,
    Applicants: <RecruiterApplicants data={ctx} />,
    Analytics: <RecruiterAnalytics data={ctx} />,
    Companies: <RecruiterCompanies data={ctx} />,
  };

  if (data.loading && !data.overview && data.jobs.length === 0) {
    return <ConsoleShell activePath={location.pathname} nav={nav} onSignOut={onSignOut} productName="placeprep.ai" subtitle="Recruiter workspace" user={user} workspaceName="Recruiter space">
      <Loading label="Loading your recruiting data" />
    </ConsoleShell>;
  }

  return (
    <ConsoleShell
      activePath={location.pathname} nav={nav} onSignOut={onSignOut}
      productName="placeprep.ai" subtitle="Post roles, screen applicants, and drive hiring decisions" user={user} workspaceName="Recruiter space"
      headerActions={<button className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => navigate('Post a job')} type="button"><Plus size={14} /> New job</button>}
    >
      {data.error && <Alert tone="error" title="Something went wrong" onRetry={() => { void data.load(); }}>{data.error}</Alert>}

      <Routes>
        <Route index element={screens.Overview} />
        <Route path="jobs" element={screens.Jobs} />
        <Route path="jobs/new" element={screens['Post a job']} />
        <Route path="applicants" element={screens.Applicants} />
        <Route path="analytics" element={screens.Analytics} />
        <Route path="companies" element={screens.Companies} />
        <Route path="*" element={<NotFound pathname={location.pathname} role={user.roles?.[0]} isSignedIn />} />
      </Routes>

      {detailLoading && (
        <div className="drawer-backdrop" onClick={() => setDetail(null)} role="presentation">
          <div className="drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Application details">
            <div className="ui-inline ui-muted"><LoaderCircle className="spinner" size={16} /> Loading candidate details…</div>
          </div>
        </div>
      )}

      {(detail || detailError) && !detailLoading && (
        <div className="drawer-backdrop" onClick={() => { setDetail(null); setDetailError(''); }} role="presentation">
          <div className="drawer" onClick={(event) => event.stopPropagation()} role="dialog" aria-label="Application details">
            <div className="ui-inline" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
              <h2 style={{ fontSize: 'var(--text-lg)', margin: 0 }}>Application details</h2>
              <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => { setDetail(null); setDetailError(''); }} type="button" aria-label="Close"><X size={16} /></button>
            </div>
            {detailError ? <Alert tone="error" title="Cannot show this profile">{detailError}</Alert> : detail && (() => {
              const app = detail.application ?? {};
              const candidate = (detail.candidate ?? app.candidate ?? {}) as Record<string, unknown>;
              const show = (label: string, value: unknown) => value !== null && value !== undefined && String(value).length > 0
                ? <div key={label} style={{ marginBottom: 10 }}><div className="ui-muted" style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div><div>{String(value)}</div></div>
                : null;
              return (
                <div className="ui-stack" style={{ gap: 14 }}>
                  <div className="ui-inline" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="ui-chip ui-chip--brand">{String(app.stage ?? 'applied')}</span>
                    {app.match_score !== null && app.match_score !== undefined ? <span className="ui-chip">Match {Math.round(Number(app.match_score))}%</span> : null}
                    {app.applied_at ? <span className="ui-chip">Applied {new Date(String(app.applied_at)).toLocaleDateString()}</span> : null}
                  </div>
                  <div>
                    <h3 style={{ fontSize: 'var(--text-base)', margin: '0 0 6px' }}>{String(candidate.full_name ?? candidate.name ?? 'Candidate')}</h3>
                    <div className="ui-muted" style={{ fontSize: 'var(--text-sm)' }}>{String(candidate.email ?? app.candidate_email ?? '')}</div>
                  </div>
                  {show('Phone', candidate.phone)}
                  {show('Institution', candidate.institution_name ?? candidate.institution)}
                  {show('Branch', candidate.branch)}
                  {show('Graduation year', candidate.graduation_year)}
                  {show('CGPA', candidate.cgpa)}
                  {show('Experience (months)', candidate.experience_months)}
                  {show('Location', candidate.location)}
                  {show('Skills', Array.isArray(candidate.skills) ? (candidate.skills as unknown[]).join(', ') : candidate.skills)}
                  {show('Cover letter', app.cover_letter)}
                  {show('Resume', (app.resume as { filename?: string } | null)?.filename)}
                  {Array.isArray(detail.notes) && detail.notes.length > 0 && (
                    <div>
                      <div className="ui-muted" style={{ fontSize: 'var(--text-xs)', textTransform: 'uppercase', marginBottom: 6 }}>Notes</div>
                      <div className="ui-list" style={{ padding: 0 }}>
                        {detail.notes.map((note, index) => <li key={index} style={{ width: '100%' }}><span style={{ flex: 1 }}>{String(note.body ?? '')}</span></li>)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </ConsoleShell>
  );
}
