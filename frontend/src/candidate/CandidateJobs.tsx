import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowRight, Bookmark, BookmarkCheck, BriefcaseBusiness, Building2, CheckCircle2, Filter, LoaderCircle,
  MapPin, Mic, MicOff, Search, Sparkles, Wallet, X,
} from 'lucide-react';
import { api, describeError, formatCurrency, formatDate } from '../shared/client';
import { Alert, Empty, Loading, Meter, Panel, Pager, Select, useVoiceInput } from '../shared/ui';

type Job = {
  id: string; title: string; description: string; required_skills: string[]; role_id: string | null;
  role_name: string | null; industry: string | null; company_name: string; location: string | null;
  experience_level: 'any' | 'freshers' | 'experienced'; employment_type: string; seniority: string;
  work_mode: string; min_experience_months: number; max_experience_months: number | null;
  package_min: number | null; package_max: number | null; deadline: string | null; rounds: string[];
  fit_score: number | null; already_applied: boolean; saved: boolean;
};
type Company = {
  id: string; name: string; website: string | null; open_jobs: number; fresher_friendly: number;
  experienced_roles: number; industries: string[] | null; min_package: number | null; max_package: number | null;
};
type Resume = { id: string; title: string; is_primary: boolean };
type Application = { id: string; job_id: string; status: string; stage: string; applied_at: string; title: string; company_name: string; match_score: number | null };

type Filters = {
  search: string; industry: string; experience: 'any' | 'freshers' | 'experienced';
  employmentType: string; workMode: string; minPackage: string; eligibleOnly: boolean;
};

const emptyFilters: Filters = { search: '', industry: '', experience: 'any', employmentType: 'any', workMode: 'any', minPackage: '', eligibleOnly: true };

export default function CandidateJobsWorkspace({
  accessToken: _accessToken, onNavigate, onPracticeRole, onEngagement,
}: {
  accessToken: string;
  onNavigate: (section: string) => void;
  onPracticeRole?: (roleId: string) => void;
  onEngagement?: (payload: unknown) => void;
}) {
  // The Jobs / Companies / My applications tabs live in the URL (?tab=…), so
  // back/forward and a refresh bring the user back to the same tab.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const tab: 'jobs' | 'companies' | 'applications' = tabParam === 'companies' || tabParam === 'applications' ? tabParam : 'jobs';
  const setTab = useCallback((next: 'jobs' | 'companies' | 'applications') => {
    setSearchParams((current) => {
      const params = new URLSearchParams(current);
      if (next === 'jobs') params.delete('tab'); else params.set('tab', next);
      return params;
    }, { replace: true });
  }, [setSearchParams]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [resumeId, setResumeId] = useState('');
  const [industries, setIndustries] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);
  const pageSize = 12;
  const voice = useVoiceInput((text) => setFilters((current) => ({ ...current, search: text })));

  const loadJobs = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(page), pageSize: String(pageSize) });
    if (filters.search) params.set('search', filters.search);
    if (filters.industry) params.set('industry', filters.industry);
    if (filters.experience !== 'any') params.set('experience', filters.experience);
    if (filters.employmentType !== 'any') params.set('employmentType', filters.employmentType);
    if (filters.workMode !== 'any') params.set('workMode', filters.workMode);
    if (filters.minPackage) params.set('minPackage', filters.minPackage);
    if (filters.eligibleOnly) params.set('eligibleOnly', 'true');
    try {
      const result = await api<{ jobs: Job[]; pagination: { total: number }; industries: string[] }>(`/api/v1/jobs?${params.toString()}`);
      setJobs(result.jobs ?? []);
      setTotal(result.pagination?.total ?? 0);
      setIndustries(result.industries ?? []);
    } catch (cause) {
      setError(describeError(cause, 'Jobs could not be loaded.'));
    } finally {
      setLoading(false);
    }
  }, [page, filters]);

  useEffect(() => { void loadJobs(); }, [loadJobs]);

  useEffect(() => {
    Promise.all([
      api<{ resumes: Resume[] }>('/api/v1/resumes').catch(() => ({ resumes: [] })),
      api<{ companies: Company[] }>('/api/v1/jobs/companies').catch(() => ({ companies: [] })),
      api<{ applications: Application[] }>('/api/v1/jobs/applications/mine').catch(() => ({ applications: [] })),
    ]).then(([resumeResult, companyResult, applicationResult]) => {
      setResumes(resumeResult.resumes ?? []);
      setResumeId(resumeResult.resumes?.find((resume) => resume.is_primary)?.id ?? resumeResult.resumes?.[0]?.id ?? '');
      setCompanies(companyResult.companies ?? []);
      setApplications(applicationResult.applications ?? []);
    });
  }, []);

  async function apply(job: Job) {
    if (!resumeId) { onNavigate('My resume'); return; }
    setBusyId(job.id);
    setError('');
    setNotice('');
    try {
      const result = await api<{ engagement?: { points: number; cheer: string } }>(`/api/v1/jobs/${job.id}/apply`, { method: 'POST', body: { resumeId } });
      setJobs((current) => current.map((item) => item.id === job.id ? { ...item, already_applied: true } : item));
      setApplications((current) => [{ id: `temp-${job.id}`, job_id: job.id, status: 'applied', stage: 'applied', applied_at: new Date().toISOString(), title: job.title, company_name: job.company_name, match_score: job.fit_score }, ...current]);
      setNotice(`Application sent to ${job.company_name}. Track it under My applications.`);
      if (result.engagement) onEngagement?.(result.engagement);
    } catch (cause) {
      setError(describeError(cause, 'Your application could not be submitted.'));
    } finally {
      setBusyId('');
    }
  }

  async function toggleSave(job: Job) {
    try {
      await api(`/api/v1/saved-jobs/${job.id}`, { method: job.saved ? 'DELETE' : 'POST' });
      setJobs((current) => current.map((item) => item.id === job.id ? { ...item, saved: !item.saved } : item));
    } catch (cause) {
      setError(describeError(cause, 'That job could not be saved.'));
    }
  }

  function updateFilter<K extends keyof Filters>(key: K, value: Filters[K]) {
    setPage(1);
    setFilters((current) => ({ ...current, [key]: value }));
  }

  const activeFilterCount = useMemo(() => Object.entries(filters).filter(([key, value]) => {
    if (key === 'experience' || key === 'employmentType' || key === 'workMode') return value !== 'any';
    if (key === 'eligibleOnly') return value === false;
    return Boolean(value);
  }).length, [filters]);

  return (
    <section className="ui-stack" style={{ gap: 20 }}>
      <header className="ui-inline" style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <div className="ui-kicker">OPEN OPPORTUNITIES · {total} live</div>
          <h1 style={{ margin: '6px 0 4px', fontFamily: 'Manrope, sans-serif', fontSize: 'var(--text-lg)' }}>Explore jobs</h1>
          <p className="ui-muted" style={{ margin: 0, maxWidth: '70ch' }}>
            Every field from engineering to commerce, design, healthcare, law, media and public sector — freshers and experienced roles, all companies hiring now.
          </p>
        </div>
        <div className="ui-toolbar">
          {(['jobs', 'companies', 'applications'] as const).map((item) => (
            <button key={item} className={`ui-btn ui-btn--sm ${tab === item ? 'ui-btn--primary' : 'ui-btn--ghost'}`} onClick={() => setTab(item)} type="button">
              {item === 'jobs' ? <BriefcaseBusiness size={14} /> : item === 'companies' ? <Building2 size={14} /> : <CheckCircle2 size={14} />}
              {item === 'jobs' ? 'Jobs' : item === 'companies' ? `Companies (${companies.length})` : `My applications (${applications.length})`}
            </button>
          ))}
        </div>
      </header>

      {error && <Alert tone="error" title="Something went wrong" onRetry={() => { void loadJobs(); }}>{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}

      {tab === 'jobs' && (
        <>
          <div className="ui-panel" style={{ padding: '16px 18px' }}>
            <div className="ui-toolbar" style={{ gap: 10 }}>
              <label className="ui-input ui-inline" style={{ gap: 8, flex: '1 1 240px', padding: '4px 10px' }}>
                <Search size={16} color="var(--muted-legible)" />
                <input
                  aria-label="Search jobs"
                  onChange={(event) => updateFilter('search', event.target.value)}
                  placeholder={voice.listening ? 'Listening…' : 'Search title, company or skill'}
                  style={{ border: 0, outline: 0, background: 'transparent', width: '100%', fontSize: 'var(--text-sm)', padding: '8px 0' }}
                  value={filters.search}
                />
                <button
                  aria-label={voice.listening ? 'Stop voice search' : 'Search by voice'}
                  className={`ui-btn ui-btn--sm ${voice.listening ? 'ui-btn--danger' : 'ui-btn--ghost'}`}
                  disabled={!voice.supported}
                  onClick={() => { if (voice.listening) voice.stop(); else voice.start(); }}
                  title={voice.supported ? 'Search by voice' : 'Voice search is not supported in this browser'}
                  type="button"
                >
                  {voice.listening ? <MicOff size={14} /> : <Mic size={14} />}
                </button>
                {filters.search && <button aria-label="Clear search" className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => updateFilter('search', '')} type="button"><X size={14} /></button>}
              </label>
              <Select ariaLabel="Career field" onChange={(value) => updateFilter('industry', value)} options={industries.map((item) => ({ value: item, label: item }))} placeholder="All fields" value={filters.industry} />
              <Select ariaLabel="Experience" onChange={(value) => updateFilter('experience', value as Filters['experience'])} options={[{ value: 'freshers', label: 'Freshers' }, { value: 'experienced', label: 'Experienced' }]} placeholder="Freshers & experienced" value={filters.experience === 'any' ? '' : filters.experience} />
              <Select ariaLabel="Work mode" onChange={(value) => updateFilter('workMode', value || 'any')} options={[{ value: 'remote', label: 'Remote' }, { value: 'hybrid', label: 'Hybrid' }, { value: 'onsite', label: 'On-site' }]} placeholder="Any work mode" value={filters.workMode === 'any' ? '' : filters.workMode} />
              <Select ariaLabel="Employment type" onChange={(value) => updateFilter('employmentType', value || 'any')} options={[{ value: 'full_time', label: 'Full time' }, { value: 'internship', label: 'Internship' }, { value: 'part_time', label: 'Part time' }, { value: 'contract', label: 'Contract' }, { value: 'apprenticeship', label: 'Apprenticeship' }]} placeholder="Any type" value={filters.employmentType === 'any' ? '' : filters.employmentType} />
              <button
                className={`ui-btn ui-btn--sm ${filters.eligibleOnly ? 'ui-btn--secondary' : 'ui-btn--ghost'}`}
                onClick={() => updateFilter('eligibleOnly', !filters.eligibleOnly)}
                type="button"
              >
                <Filter size={14} /> {filters.eligibleOnly ? 'Eligible only' : 'All postings'}
              </button>
              {activeFilterCount > 0 && (
                <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => { setFilters(emptyFilters); setPage(1); }} type="button">Clear ({activeFilterCount})</button>
              )}
            </div>
            {voice.error && <p className="ui-muted" style={{ fontSize: 'var(--text-xs)', margin: '8px 0 0' }}>{voice.error}</p>}
          </div>

          {resumes.length > 0 && (
            <div className="ui-inline">
              <span className="ui-stat-label">Apply with</span>
              <div style={{ maxWidth: 320, flex: 1 }}>
                <Select ariaLabel="Resume to apply with" onChange={setResumeId} options={resumes.map((resume) => ({ value: resume.id, label: `${resume.title}${resume.is_primary ? ' · primary' : ''}` }))} value={resumeId} />
              </div>
            </div>
          )}

          {loading ? <Loading label="Loading opportunities" /> : jobs.length === 0 ? (
            <Empty title="No jobs match these filters" action={<button className="ui-btn ui-btn--ghost" onClick={() => { setFilters(emptyFilters); setPage(1); }} type="button">Clear filters</button>}>
              {resumes.length === 0 ? 'Add a resume so we can check eligibility, or relax the filters.' : 'Try a broader field or turn off “eligible only”.'}
            </Empty>
          ) : (
            <div className="job-board">
              {jobs.map((job) => (
                <article className="job-tile" key={job.id}>
                  <div className="job-tile-head">
                    <div>
                      <div className="ui-inline" style={{ gap: 6 }}>
                        <span className="ui-chip ui-chip--brand">{job.company_name}</span>
                        {job.industry && <span className="ui-chip">{job.industry}</span>}
                        {job.already_applied && <span className="ui-chip ui-chip--info"><CheckCircle2 size={11} /> Applied</span>}
                      </div>
                      <h3>{job.title}</h3>
                    </div>
                    {job.fit_score !== null && (
                      <div className="job-fit-badge">
                        <strong>{Math.round(job.fit_score)}<small>%</small></strong>
                        <span>fit</span>
                      </div>
                    )}
                  </div>

                  <div className="ui-inline" style={{ gap: 8, marginBottom: 10 }}>
                    {job.location && <span className="ui-chip"><MapPin size={11} /> {job.location}</span>}
                    <span className="ui-chip">{job.work_mode}</span>
                    <span className="ui-chip">{job.experience_level === 'any' ? 'Freshers & experienced' : job.experience_level}</span>
                    <span className="ui-chip">{(job.employment_type ?? 'full_time').replace('_', ' ')}</span>
                    {(job.package_min || job.package_max) && <span className="ui-chip ui-chip--accent"><Wallet size={11} /> {formatCurrency(job.package_min)}{job.package_max ? ` – ${formatCurrency(job.package_max)}` : '+'}</span>}
                    {job.deadline && <span className="ui-chip">Apply by {formatDate(job.deadline)}</span>}
                  </div>

                  <p className={`job-tile-description ${expanded === job.id ? 'is-expanded' : ''}`}>{job.description}</p>
                  {job.description.length > 160 && (
                    <button className="text-link" style={{ marginBottom: 8, fontSize: 'var(--text-xs)' }} onClick={() => setExpanded(expanded === job.id ? null : job.id)} type="button">
                      {expanded === job.id ? 'Show less' : 'Read more'}
                    </button>
                  )}

                  {job.required_skills.length > 0 && (
                    <div className="ui-inline" style={{ gap: 6, marginBottom: 12 }}>
                      {job.required_skills.slice(0, 6).map((skill) => <span className="ui-chip" key={skill}>{skill}</span>)}
                    </div>
                  )}

                  {job.rounds.length > 0 && <p className="ui-muted" style={{ fontSize: 'var(--text-xs)', margin: '0 0 12px' }}><strong>Rounds:</strong> {job.rounds.join(' · ')}</p>}

                  <div className="ui-toolbar" style={{ gap: 8 }}>
                    <button
                      className="ui-btn ui-btn--primary ui-btn--sm"
                      disabled={job.already_applied || busyId === job.id || resumes.length === 0}
                      onClick={() => { void apply(job); }}
                      type="button"
                    >
                      {busyId === job.id ? <LoaderCircle className="spinner" size={14} /> : job.already_applied ? <CheckCircle2 size={14} /> : <ArrowRight size={14} />}
                      {resumes.length === 0 ? 'Add a resume to apply' : job.already_applied ? 'Applied' : busyId === job.id ? 'Submitting' : 'Apply now'}
                    </button>
                    {job.role_id && onPracticeRole && (
                      <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => onPracticeRole(job.role_id!)} type="button">
                        <Sparkles size={14} /> Practise for this role
                      </button>
                    )}
                    <button className="ui-btn ui-btn--ghost ui-btn--sm" onClick={() => { void toggleSave(job); }} type="button" title={job.saved ? 'Remove from saved' : 'Save this job'}>
                      {job.saved ? <BookmarkCheck size={14} /> : <Bookmark size={14} />} {job.saved ? 'Saved' : 'Save'}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <Pager onChange={setPage} page={page} pageSize={pageSize} total={total} />
        </>
      )}

      {tab === 'companies' && (
        <Panel title="Every company hiring now" kicker={`${companies.length} companies`} description="Fresher-friendly and experienced roles, with the fields they hire for.">
          {companies.length === 0 ? <Empty title="No companies hiring yet">New postings appear here automatically.</Empty> : (
            <div className="ui-grid ui-grid--3">
              {companies.map((company) => (
                <article className="company-tile" key={company.id}>
                  <div className="company-monogram">{company.name.slice(0, 2).toUpperCase()}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <strong style={{ fontSize: 'var(--text-sm)' }}>{company.name}</strong>
                    <div className="ui-inline" style={{ gap: 6, marginTop: 6 }}>
                      <span className="ui-chip ui-chip--brand">{company.open_jobs} open</span>
                      {company.fresher_friendly > 0 && <span className="ui-chip ui-chip--info">{company.fresher_friendly} for freshers</span>}
                      {company.experienced_roles > 0 && <span className="ui-chip ui-chip--accent">{company.experienced_roles} experienced</span>}
                    </div>
                    {company.industries?.length ? <p className="ui-muted" style={{ fontSize: 'var(--text-xs)', margin: '6px 0 0' }}>{company.industries.filter(Boolean).join(' · ')}</p> : null}
                    {(company.min_package || company.max_package) ? <Meter value={Math.min(100, ((company.max_package ?? 0) / 3_000_000) * 100)} accent /> : null}
                    <p className="ui-muted" style={{ fontSize: 'var(--text-xs)', margin: '6px 0 0' }}>
                      {company.min_package ? `${formatCurrency(company.min_package)} – ${formatCurrency(company.max_package)}` : 'Package not listed'}
                    </p>
                  </div>
                  <ArrowRight size={16} color="var(--brand-500)" />
                </article>
              ))}
            </div>
          )}
        </Panel>
      )}

      {tab === 'applications' && (
        <Panel title="My applications" kicker={`${applications.length} submitted`} description="Every application, its current stage and how you matched.">
          {applications.length === 0 ? (
            <Empty title="No applications yet" action={<button className="ui-btn ui-btn--primary ui-btn--sm" onClick={() => setTab('jobs')} type="button">Browse jobs</button>}>
              Apply to a role and it will show up here with live status.
            </Empty>
          ) : (
            <div className="ui-table-wrap">
              <table className="ui-table">
                <thead><tr><th>Role</th><th>Company</th><th>Match</th><th>Stage</th><th>Applied</th></tr></thead>
                <tbody>
                  {applications.map((application) => (
                    <tr key={application.id}>
                      <td><strong>{application.title}</strong></td>
                      <td>{application.company_name}</td>
                      <td>{application.match_score !== null ? `${Math.round(application.match_score)}%` : '—'}</td>
                      <td><span className={`ui-chip ${application.stage === 'rejected' ? 'ui-chip--danger' : application.stage === 'shortlisted' || application.stage === 'offer' ? 'ui-chip--brand' : ''}`}>{application.stage}</span></td>
                      <td>{formatDate(application.applied_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}
    </section>
  );
}
