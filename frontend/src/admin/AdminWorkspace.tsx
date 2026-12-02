import { useEffect, useState } from 'react';
import {
  Ban,
  Building2,
  CheckCircle2,
  LoaderCircle,
  RefreshCw,
  ScrollText,
  Settings2,
  ShieldCheck,
  TrendingUp,
  UserCog,
} from 'lucide-react';
import { apiRequest, formatDateTime, titleCase } from '../shared/api';

type Analytics = {
  usersByRole: Array<{ slug: string; total: number }>;
  activity: { today: number; week: number; month: number };
  funnel: Array<{ stage: string; count: number }>;
  averages: { avg_resume: number | null; avg_assessment: number | null; avg_interview: number | null };
  health: { suspended: number; open_jobs: number; questions: number };
};
type AdminUser = { id: string; email: string; name: string; roles: string[]; created_at: string; suspended_at: string | null; email_verified_at: string | null };
type Settings = { settings: Array<{ key: string; value: unknown }>; scoringWeights: Record<string, number>; scoringWeightTotal: number };
type AuditLog = { id: string; action: string; resource_type: string; resource_id: string | null; actor: string | null; details: Record<string, unknown>; created_at: string };
type CatalogRole = { id: string; slug: string; name: string; description: string; active: boolean; skills: Array<{ name: string; weight: number; mustHave: boolean }> };
type Institution = { id: string; name: string; domain: string | null; verified_at: string | null; batches: number };
type Company = { id: string; name: string; website: string | null; verified_at: string | null; jobs: number };
type Question = { id: string; question_type: string; topic: string; difficulty: string; prompt: string; approved_at: string | null; owner: string | null };

type Tab = 'overview' | 'users' | 'settings' | 'catalog' | 'verification' | 'audit';

const ROLES = ['candidate', 'recruiter', 'placement_officer', 'mentor', 'super_admin'] as const;
const WEIGHT_KEYS = ['resume', 'roleFit', 'assessments', 'interviews', 'profile'] as const;

export default function AdminWorkspace({ accessToken }: { accessToken: string }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState('');
  const [settings, setSettings] = useState<Settings | null>(null);
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [catalog, setCatalog] = useState<CatalogRole[]>([]);
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function loadAnalytics() {
    setLoading(true);
    setError('');
    try {
      setAnalytics(await apiRequest<Analytics>('/api/v1/admin/analytics', accessToken));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Platform analytics could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  async function loadUsers(query = search) {
    try {
      const suffix = query.trim() ? `?search=${encodeURIComponent(query.trim())}` : '';
      const result = await apiRequest<{ users: AdminUser[] }>(`/api/v1/admin/users${suffix}`, accessToken);
      setUsers(result.users ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Users could not be loaded.');
    }
  }

  async function loadSettings() {
    try {
      const result = await apiRequest<Settings>('/api/v1/admin/settings', accessToken);
      setSettings(result);
      setWeights(Object.fromEntries(Object.entries(result.scoringWeights).map(([key, value]) => [key, String(value)])));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Settings could not be loaded.');
    }
  }

  async function loadCatalog() {
    try {
      const result = await apiRequest<{ roles: CatalogRole[] }>('/api/v1/admin/roles', accessToken);
      setCatalog(result.roles ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Role catalog could not be loaded.');
    }
  }

  async function loadVerification() {
    try {
      const [institutionResult, questionResult] = await Promise.all([
        apiRequest<{ institutions: Institution[]; companies: Company[] }>('/api/v1/admin/institutions', accessToken),
        apiRequest<{ questions: Question[] }>('/api/v1/admin/questions', accessToken),
      ]);
      setInstitutions(institutionResult.institutions ?? []);
      setCompanies(institutionResult.companies ?? []);
      setQuestions(questionResult.questions ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Verification data could not be loaded.');
    }
  }

  async function loadLogs() {
    try {
      const result = await apiRequest<{ logs: AuditLog[] }>('/api/v1/admin/audit-logs', accessToken);
      setLogs(result.logs ?? []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Audit logs could not be loaded.');
    }
  }

  useEffect(() => {
    void loadAnalytics();
    void loadUsers('');
    void loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken]);

  function openTab(next: Tab) {
    setTab(next);
    setError('');
    setNotice('');
    if (next === 'users') void loadUsers();
    if (next === 'settings') void loadSettings();
    if (next === 'catalog') void loadCatalog();
    if (next === 'verification') void loadVerification();
    if (next === 'audit') void loadLogs();
  }

  async function changeRole(userId: string, role: string) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/admin/users/${userId}/role`, accessToken, { method: 'PATCH', body: JSON.stringify({ role }) });
      setNotice(`Role updated to ${titleCase(role)}.`);
      await loadUsers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The role could not be changed.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleSuspension(user: AdminUser) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/admin/users/${user.id}/suspension`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ suspended: !user.suspended_at }),
      });
      setNotice(user.suspended_at ? 'Account restored.' : 'Account suspended.');
      await loadUsers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The account could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  const weightTotal = WEIGHT_KEYS.reduce((sum, key) => sum + Number(weights[key] || 0), 0);

  async function saveWeights(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await apiRequest('/api/v1/admin/settings', accessToken, {
        method: 'PUT',
        body: JSON.stringify({
          settings: [{
            key: 'scoring_weights',
            value: Object.fromEntries(WEIGHT_KEYS.map((key) => [key, Number(weights[key] || 0)])),
            description: 'Placement probability component weights (must total 100).',
          }],
        }),
      });
      setNotice('Scoring weights saved.');
      await loadSettings();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The weights could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleQuestion(question: Question) {
    setBusy(true);
    setError('');
    try {
      await apiRequest(`/api/v1/admin/questions/${question.id}/approval`, accessToken, {
        method: 'PATCH',
        body: JSON.stringify({ approved: !question.approved_at }),
      });
      await loadVerification();
      setNotice(question.approved_at ? 'Question retired.' : 'Question approved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The question could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleInstitution(institution: Institution) {
    setBusy(true);
    try {
      await apiRequest(`/api/v1/admin/institutions/${institution.id}/verification`, accessToken, {
        method: 'PATCH', body: JSON.stringify({ verified: !institution.verified_at }),
      });
      await loadVerification();
      setNotice(institution.verified_at ? 'Institution unverified.' : 'Institution verified.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The institution could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function toggleCompany(company: Company) {
    setBusy(true);
    try {
      await apiRequest(`/api/v1/admin/companies/${company.id}/verification`, accessToken, {
        method: 'PATCH', body: JSON.stringify({ verified: !company.verified_at }),
      });
      await loadVerification();
      setNotice(company.verified_at ? 'Company unverified.' : 'Company verified.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The company could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  const tabs: Array<{ id: Tab; label: string; icon: typeof UserCog }> = [
    { id: 'overview', label: 'Overview', icon: TrendingUp },
    { id: 'users', label: 'Users', icon: UserCog },
    { id: 'settings', label: 'Scoring', icon: Settings2 },
    { id: 'catalog', label: 'Role catalog', icon: ShieldCheck },
    { id: 'verification', label: 'Verification', icon: Building2 },
    { id: 'audit', label: 'Audit log', icon: ScrollText },
  ];

  return (
    <section className="role-workspace">
      <div className="resume-page-heading">
        <div>
          <div className="section-kicker">PLATFORM ADMINISTRATION</div>
          <h1>Operate the platform with a visible trail.</h1>
          <p>Every privileged change below is written to the audit log with your account and request id.</p>
        </div>
        <button className="date-button" onClick={() => { void loadAnalytics(); }} type="button"><RefreshCw size={15} /> Refresh</button>
      </div>

      {error && <div className="resume-error" role="alert">{error}</div>}
      {notice && !error && (
        <div className="role-notice" role="status"><CheckCircle2 size={15} /> {notice}<button className="text-link" onClick={() => setNotice('')} type="button">Dismiss</button></div>
      )}

      <nav className="role-tabs" aria-label="Administration sections">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button className={`role-tab ${tab === id ? 'role-tab-active' : ''}`} key={id} onClick={() => openTab(id)} type="button">
            <Icon size={14} /> {label}
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="workspace-loading"><LoaderCircle className="spinner" size={18} />Loading platform data</div>
      ) : tab === 'overview' ? (
        <>
          <section className="metrics-grid">
            <article className="metric-card">
              <div className="metric-head"><span>ACTIVE USERS · 7 DAYS</span><span className="metric-icon"><TrendingUp size={16} /></span></div>
              <div className="score-line"><strong>{analytics?.activity.week ?? 0}</strong></div>
              <div className="metric-foot"><span>{analytics?.activity.today ?? 0} today · {analytics?.activity.month ?? 0} this month</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-head"><span>OPEN JOBS</span><span className="metric-icon"><Building2 size={16} /></span></div>
              <div className="score-line"><strong>{analytics?.health.open_jobs ?? 0}</strong></div>
              <div className="metric-foot"><span>{analytics?.health.questions ?? 0} questions in the bank</span></div>
            </article>
            <article className="metric-card">
              <div className="metric-head"><span>SUSPENDED</span><span className="metric-icon"><Ban size={16} /></span></div>
              <div className="score-line"><strong>{analytics?.health.suspended ?? 0}</strong></div>
              <div className="metric-foot"><span>Accounts on hold</span></div>
            </article>
          </section>

          <div className="role-grid-2">
            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">ONBOARDING FUNNEL</div><h2>Signup to offer</h2></div></div>
              <div className="role-bar-list">
                {(analytics?.funnel ?? []).map((stage, _index, list) => {
                  const first = list[0]?.count || 1;
                  return (
                    <div className="role-bar-row" key={stage.stage}>
                      <div className="role-bar-meta"><span>{stage.stage}</span><strong>{stage.count}</strong></div>
                      <div className="role-bar-track"><span style={{ width: `${Math.max(2, Math.round((stage.count / first) * 100))}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            </section>
            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">USERS BY ROLE</div><h2>Account mix</h2></div></div>
              <div className="role-bar-list">
                {(analytics?.usersByRole ?? []).map((row) => (
                  <div className="role-bar-row" key={row.slug}>
                    <div className="role-bar-meta"><span>{titleCase(row.slug)}</span><strong>{row.total}</strong></div>
                  </div>
                ))}
              </div>
              <div className="role-chip-list">
                <span className="role-chip">Avg resume {analytics?.averages.avg_resume ?? '—'}</span>
                <span className="role-chip">Avg assessment {analytics?.averages.avg_assessment ?? '—'}</span>
                <span className="role-chip">Avg interview {analytics?.averages.avg_interview ?? '—'}</span>
              </div>
            </section>
          </div>
        </>
      ) : tab === 'users' ? (
        <section className="panel">
          <div className="section-heading">
            <div><div className="section-kicker">USER MANAGEMENT</div><h2>Accounts and roles</h2></div>
            <form className="role-search" onSubmit={(event) => { event.preventDefault(); void loadUsers(); }}>
              <input aria-label="Search users" onChange={(event) => setSearch(event.target.value)} placeholder="Search name or email" value={search} />
              <button className="date-button" type="submit">Search</button>
            </form>
          </div>
          <div className="role-table-wrap">
            <table className="role-table">
              <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th /></tr></thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>{user.name}</td>
                    <td>{user.email}</td>
                    <td>
                      <select
                        aria-label={`Role for ${user.email}`}
                        disabled={busy}
                        onChange={(event) => { void changeRole(user.id, event.target.value); }}
                        value={user.roles[0] ?? 'candidate'}
                      >
                        {ROLES.map((role) => <option key={role} value={role}>{titleCase(role)}</option>)}
                      </select>
                    </td>
                    <td>{user.suspended_at ? <span className="match-pill peach">Suspended</span> : <span className="match-pill mint">Active</span>}</td>
                    <td><button className="text-link" disabled={busy} onClick={() => { void toggleSuspension(user); }} type="button">{user.suspended_at ? 'Restore' : 'Suspend'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!users.length && <p className="resume-empty">No accounts match this search.</p>}
        </section>
      ) : tab === 'settings' ? (
        <section className="panel">
          <div className="section-heading"><div><div className="section-kicker">PLACEMENT PROBABILITY MODEL</div><h2>Component weights</h2></div><span className={`match-pill ${Math.abs(weightTotal - 100) < 0.001 ? 'mint' : 'critical'}`}>Total {weightTotal}</span></div>
          <p className="role-hint">Weights must total exactly 100. A weight set that does not add up is rejected, so the published score stays interpretable.</p>
          <form className="role-form" onSubmit={saveWeights}>
            <div className="role-weight-grid">
              {WEIGHT_KEYS.map((key) => (
                <label key={key}>{titleCase(key)} weight
                  <input
                    max={100}
                    min={0}
                    onChange={(event) => setWeights({ ...weights, [key]: event.target.value })}
                    type="number"
                    value={weights[key] ?? ''}
                  />
                </label>
              ))}
            </div>
            <button className="practice-button" disabled={busy || Math.abs(weightTotal - 100) > 0.001} type="submit">
              {busy ? <LoaderCircle className="spinner" size={15} /> : null} Save weights
            </button>
            {settings && <p className="role-hint">Current stored total: {settings.scoringWeightTotal}</p>}
          </form>
        </section>
      ) : tab === 'catalog' ? (
        <section className="panel">
          <div className="section-heading"><div><div className="section-kicker">ROLE &amp; SKILL CATALOG</div><h2>Career profiles</h2></div><span className="action-counter">{catalog.length} roles</span></div>
          <div className="role-card-grid">
            {catalog.map((role) => (
              <article className="role-card" key={role.id}>
                <div className="role-card-top">
                  <strong>{role.name}</strong>
                  <span className={`match-pill ${role.active ? 'mint' : 'peach'}`}>{role.active ? 'Active' : 'Retired'}</span>
                </div>
                <p className="role-card-sub">{role.slug}</p>
                <div className="role-chip-list">
                  {(role.skills ?? []).slice(0, 6).map((skill) => (
                    <span className="role-chip" key={skill.name}>
                      {skill.name}{skill.mustHave ? ' · must' : ''} · {Math.round(Number(skill.weight))}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
          {!catalog.length && <p className="resume-empty">No catalog roles yet.</p>}
        </section>
      ) : tab === 'verification' ? (
        <>
          <div className="role-grid-2">
            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">INSTITUTIONS</div><h2>Verify colleges</h2></div></div>
              <div className="role-table-wrap">
                <table className="role-table">
                  <thead><tr><th>Institution</th><th>Batches</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {institutions.map((institution) => (
                      <tr key={institution.id}>
                        <td>{institution.name}</td>
                        <td>{institution.batches}</td>
                        <td>{institution.verified_at ? <span className="match-pill mint">Verified</span> : <span className="match-pill peach">Pending</span>}</td>
                        <td><button className="text-link" disabled={busy} onClick={() => { void toggleInstitution(institution); }} type="button">{institution.verified_at ? 'Unverify' : 'Verify'}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">COMPANIES</div><h2>Verify recruiters</h2></div></div>
              <div className="role-table-wrap">
                <table className="role-table">
                  <thead><tr><th>Company</th><th>Jobs</th><th>Status</th><th /></tr></thead>
                  <tbody>
                    {companies.map((company) => (
                      <tr key={company.id}>
                        <td>{company.name}</td>
                        <td>{company.jobs}</td>
                        <td>{company.verified_at ? <span className="match-pill mint">Verified</span> : <span className="match-pill peach">Pending</span>}</td>
                        <td><button className="text-link" disabled={busy} onClick={() => { void toggleCompany(company); }} type="button">{company.verified_at ? 'Unverify' : 'Verify'}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
          <section className="panel">
            <div className="section-heading"><div><div className="section-kicker">QUESTION BANK</div><h2>Moderate submissions</h2></div><span className="action-counter">{questions.length}</span></div>
            <div className="role-table-wrap">
              <table className="role-table">
                <thead><tr><th>Prompt</th><th>Topic</th><th>Difficulty</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {questions.slice(0, 40).map((question) => (
                    <tr key={question.id}>
                      <td>{question.prompt.length > 70 ? `${question.prompt.slice(0, 70)}…` : question.prompt}</td>
                      <td>{question.topic}</td>
                      <td>{titleCase(question.difficulty)}</td>
                      <td>{question.approved_at ? <span className="match-pill mint">Approved</span> : <span className="match-pill peach">Pending</span>}</td>
                      <td><button className="text-link" disabled={busy} onClick={() => { void toggleQuestion(question); }} type="button">{question.approved_at ? 'Retire' : 'Approve'}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="panel">
          <div className="section-heading"><div><div className="section-kicker">AUDIT LOG</div><h2>Privileged changes</h2></div><span className="action-counter">{logs.length}</span></div>
          {logs.length ? (
            <div className="role-table-wrap">
              <table className="role-table">
                <thead><tr><th>When</th><th>Actor</th><th>Action</th><th>Resource</th><th>Details</th></tr></thead>
                <tbody>
                  {logs.map((log) => (
                    <tr key={log.id}>
                      <td>{formatDateTime(log.created_at)}</td>
                      <td>{log.actor ?? 'system'}</td>
                      <td><code>{log.action}</code></td>
                      <td>{log.resource_type}</td>
                      <td className="role-muted">{Object.keys(log.details ?? {}).length ? JSON.stringify(log.details) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="resume-empty">No privileged changes recorded yet.</p>}
        </section>
      )}
    </section>
  );
}
