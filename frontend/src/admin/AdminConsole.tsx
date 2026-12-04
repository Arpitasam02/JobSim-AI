import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import {
  Activity, BookOpen, Database, LayoutDashboard, Megaphone, Search, ServerCog, ShieldCheck, Users,
} from 'lucide-react';
import type { SessionUser } from '../shared/session';
import { api, describeError, formatDate, timeAgo } from '../shared/client';
import { Alert, ConsoleShell, Empty, Loading, Meter, Panel, Stat, type NavItem } from '../shared/ui';
import { createSectionRouting } from '../shared/sections';
import NotFound from '../shared/NotFound';

/**
 * URL contract for the platform-admin space (the only admin entry is
 * /admin/login; everything below lives behind that sign-in).
 *   /admin                 Overview
 *   /admin/users           User directory
 *   /admin/announcements   Announcements
 *   /admin/skills          Skill catalogue
 *   /admin/audit           Audit log
 *   /admin/health          System health
 */
const ROUTES = createSectionRouting('/admin', [
  { name: 'Overview', label: 'Overview', end: true },
  { name: 'Users', slug: 'users', label: 'User directory' },
  { name: 'Announcements', slug: 'announcements' },
  { name: 'Catalogue', slug: 'skills', label: 'Skill catalogue' },
  { name: 'Audit', slug: 'audit', label: 'Audit log' },
  { name: 'System', slug: 'health', label: 'System health' },
]);

type Health = {
  database: { status: string; serverTime: string; sizeBytes: number };
  aiService: { status: string };
  counts: { users: number; suspended: number; resumes: number; analyses: number; attempts: number; interviews: number; applications: number };
  jobs: { open: number; draft: number };
  engagement: { week_points: number; active_users: number };
};
type DirectoryUser = { id: string; name: string; email: string; email_verified_at: string | null; suspended_at: string | null; created_at: string; roles: string[]; resumes: number };
type Announcement = { id: string; title: string; body: string; audience: string; active: boolean; created_at: string; author: string | null };
type AuditEntry = { id: string; action: string; resource_type: string; created_at: string; actor: string | null };

const roles = ['candidate', 'recruiter', 'placement_team', 'mentor', 'super_admin'] as const;

function useAdminData() {
  const [health, setHealth] = useState<Health | null>(null);
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [roleFilter, setRoleFilter] = useState<'all' | typeof roles[number]>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const loadHealth = useCallback(async () => {
    try {
      setHealth(await api<Health>('/api/v1/admin/health'));
    } catch (cause) {
      setError(describeError(cause, 'Platform health could not be loaded.'));
    }
  }, []);

  const loadUsers = useCallback(async () => {
    try {
      const params = new URLSearchParams({ role: roleFilter, pageSize: '50' });
      if (search) params.set('search', search);
      const result = await api<{ users: DirectoryUser[] }>(`/api/v1/admin/directory?${params.toString()}`);
      setUsers(result.users ?? []);
    } catch (cause) {
      setError(describeError(cause, 'The user directory could not be loaded.'));
    }
  }, [roleFilter, search]);

  const loadAnnouncements = useCallback(async () => {
    try {
      const result = await api<{ announcements: Announcement[] }>('/api/v1/admin/announcements');
      setAnnouncements(result.announcements ?? []);
    } catch (cause) {
      setError(describeError(cause, 'Announcements could not be loaded.'));
    }
  }, []);

  const loadAudit = useCallback(async () => {
    try {
      const result = await api<{ logs: AuditEntry[] }>('/api/v1/admin/audit?pageSize=30').catch(() => ({ logs: [] }));
      setAudit(result.logs ?? []);
    } catch {
      setAudit([]);
    }
  }, []);

  useEffect(() => {
    setLoading(true);
    Promise.all([loadHealth(), loadUsers(), loadAnnouncements(), loadAudit()]).finally(() => setLoading(false));
  }, [loadHealth, loadUsers, loadAnnouncements, loadAudit]);

  const toggleRole = useCallback(async (target: DirectoryUser, role: string, grant: boolean) => {
    setError(''); setNotice('');
    try {
      await api(`/api/v1/admin/users/${target.id}/roles`, { method: 'POST', body: { role, grant } });
      setUsers((current) => current.map((item) => item.id === target.id
        ? { ...item, roles: grant ? [...item.roles, role] : item.roles.filter((item2) => item2 !== role) }
        : item));
      setNotice(`${grant ? 'Granted' : 'Removed'} ${role} for ${target.name}.`);
    } catch (cause) {
      setError(describeError(cause, 'The role could not be updated.'));
    }
  }, []);

  return {
    health, users, announcements, setAnnouncements, audit, roleFilter, setRoleFilter, search, setSearch,
    loading, error, notice, busy, setBusy, setError, setNotice, loadHealth, loadUsers, toggleRole,
  };
}

type AdminData = ReturnType<typeof useAdminData>;

/* ── Screens ──────────────────────────────────────────────────────────── */

function AdminOverview({ data }: { data: AdminData }) {
  const { health } = data;
  if (!health) return <Empty title="No platform snapshot yet">Health probes are still warming up.</Empty>;
  return (
    <>
      <div className="ui-grid ui-grid--4">
        <Stat label="Total users" value={health.counts.users} note={`${health.counts.suspended} suspended`} icon={<Users size={14} />} />
        <Stat label="Open jobs" value={health.jobs.open} note={`${health.jobs.draft} drafts`} tone="brand" icon={<ServerCog size={14} />} />
        <Stat label="Week activity" value={health.engagement.week_points} note={`${health.engagement.active_users} active users`} tone="accent" icon={<Activity size={14} />} />
        <Stat label="Interviews" value={health.counts.interviews} note={`${health.counts.attempts} test attempts`} icon={<ShieldCheck size={14} />} />
      </div>
      <div className="ui-grid ui-grid--2">
        <Panel title="System status" kicker="Live probes">
          <ul className="ui-list">
            <li><Database size={16} color="var(--brand-500)" /><span style={{ flex: 1 }}>Database</span><span className={`ui-chip ${health.database.status === 'up' ? 'ui-chip--brand' : 'ui-chip--danger'}`}>{health.database.status}</span></li>
            <li><ServerCog size={16} color="var(--brand-500)" /><span style={{ flex: 1 }}>AI service</span><span className={`ui-chip ${health.aiService.status === 'up' ? 'ui-chip--brand' : health.aiService.status === 'degraded' ? 'ui-chip--accent' : 'ui-chip--danger'}`}>{health.aiService.status}</span></li>
            <li><Database size={16} color="var(--brand-500)" /><span style={{ flex: 1 }}>Database size</span><strong>{(health.database.sizeBytes / 1024 / 1024).toFixed(1)} MB</strong></li>
            <li><Activity size={16} color="var(--brand-500)" /><span style={{ flex: 1 }}>Server time</span><small>{formatDate(health.database.serverTime)}</small></li>
          </ul>
        </Panel>
        <Panel title="Content totals" kicker="What is in the platform">
          <div className="ui-stack" style={{ gap: 12 }}>
            {[
              { label: 'Resumes uploaded', value: health.counts.resumes },
              { label: 'Resume analyses', value: health.counts.analyses },
              { label: 'Applications', value: health.counts.applications },
              { label: 'Mock tests submitted', value: health.counts.attempts },
            ].map((item) => (
              <div key={item.label}>
                <div className="ui-progress-label"><span>{item.label}</span><span>{item.value}</span></div>
                <Meter value={Math.min(100, (item.value / Math.max(1, health.counts.users)) * 20)} />
              </div>
            ))}
          </div>
        </Panel>
      </div>
    </>
  );
}

function AdminUsers({ data }: { data: AdminData }) {
  const { users } = data;
  return (
    <Panel title="User directory" kicker={`${users.length} shown`} actions={(
      <div className="ui-toolbar">
        <label className="ui-input ui-inline" style={{ padding: '6px 10px', gap: 6, width: 220 }}>
          <Search size={14} /><input aria-label="Search users" onChange={(event) => data.setSearch(event.target.value)} placeholder="Name or email" style={{ border: 0, outline: 0, background: 'transparent', width: '100%', fontSize: 'var(--text-sm)' }} value={data.search} />
        </label>
        <select className="ui-select" style={{ width: 170 }} onChange={(event) => data.setRoleFilter(event.target.value as typeof data.roleFilter)} value={data.roleFilter}>
          <option value="all">All roles</option>
          {roles.map((role) => <option key={role} value={role}>{role.replace('_', ' ')}</option>)}
        </select>
      </div>
    )}>
      {users.length === 0 ? <Empty title="No users match">Try a different search.</Empty> : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead><tr><th>User</th><th>Roles</th><th>Resumes</th><th>Status</th><th>Joined</th><th>Grant / revoke</th></tr></thead>
            <tbody>
              {users.map((item) => (
                <tr key={item.id}>
                  <td><strong>{item.name}</strong><br /><small className="ui-muted">{item.email}</small></td>
                  <td><div className="ui-inline" style={{ gap: 4 }}>{item.roles.map((role) => <span className="ui-chip" key={role}>{role.replace('_', ' ')}</span>)}</div></td>
                  <td>{item.resumes}</td>
                  <td>{item.suspended_at ? <span className="ui-chip ui-chip--danger">Suspended</span> : item.email_verified_at ? <span className="ui-chip ui-chip--brand">Verified</span> : <span className="ui-chip">Unverified</span>}</td>
                  <td>{formatDate(item.created_at)}</td>
                  <td>
                    <div className="ui-inline" style={{ gap: 4 }}>
                      {roles.map((role) => {
                        const has = item.roles.includes(role);
                        return (
                          <button key={role} className={`ui-btn ui-btn--sm ${has ? 'ui-btn--primary' : 'ui-btn--ghost'}`} onClick={() => { void data.toggleRole(item, role, !has); }} type="button" title={`${has ? 'Remove' : 'Grant'} ${role}`}>
                            {has ? '−' : '+'}{role.split('_')[0].slice(0, 5)}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function AdminAnnouncements({ data }: { data: AdminData }) {
  const { announcements } = data;
  const [form, setForm] = useState({ title: '', body: '', audience: 'all' });

  async function createAnnouncement(event: React.FormEvent) {
    event.preventDefault();
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      const result = await api<{ announcement: Announcement }>('/api/v1/admin/announcements', {
        method: 'POST',
        body: { title: form.title, body: form.body, audience: form.audience },
      });
      data.setAnnouncements((current) => [result.announcement, ...current]);
      setForm({ title: '', body: '', audience: 'all' });
      data.setNotice('Announcement published.');
    } catch (cause) {
      data.setError(describeError(cause, 'The announcement could not be published.'));
    } finally { data.setBusy(false); }
  }

  async function toggleAnnouncement(announcement: Announcement) {
    try {
      await api(`/api/v1/admin/announcements/${announcement.id}`, { method: 'PATCH', body: { active: !announcement.active } });
      data.setAnnouncements((current) => current.map((item) => item.id === announcement.id ? { ...item, active: !item.active } : item));
    } catch (cause) {
      data.setError(describeError(cause, 'The announcement could not be updated.'));
    }
  }

  return (
    <>
      <Panel title="Publish an announcement" kicker="Reaches every workspace">
        <form className="ui-stack" style={{ gap: 12 }} onSubmit={createAnnouncement}>
          <input className="ui-input" required onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Title" value={form.title} />
          <textarea className="ui-textarea" required rows={3} onChange={(event) => setForm({ ...form, body: event.target.value })} placeholder="What does your audience need to know?" value={form.body} />
          <div className="ui-inline">
            <select className="ui-select" style={{ width: 220 }} onChange={(event) => setForm({ ...form, audience: event.target.value })} value={form.audience}>
              <option value="all">Everyone</option>
              {roles.map((role) => <option key={role} value={role}>{role.replace('_', ' ')}</option>)}
            </select>
            <button className="ui-btn ui-btn--primary" disabled={data.busy || !form.title.trim() || !form.body.trim()} type="submit"><Megaphone size={14} /> Publish</button>
          </div>
        </form>
      </Panel>
      <Panel title="Published" kicker={`${announcements.length} announcements`}>
        {announcements.length === 0 ? <Empty title="Nothing published yet">Announcements keep each workspace informed of changes.</Empty> : (
          <div className="ui-stack" style={{ gap: 10 }}>
            {announcements.map((item) => (
              <div className="ui-panel" key={item.id} style={{ padding: 16 }}>
                <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
                  <strong>{item.title}</strong>
                  <div className="ui-inline" style={{ gap: 8 }}>
                    <span className="ui-chip">{item.audience}</span>
                    <button className={`ui-btn ui-btn--sm ${item.active ? 'ui-btn--primary' : 'ui-btn--ghost'}`} onClick={() => { void toggleAnnouncement(item); }} type="button">{item.active ? 'Active' : 'Paused'}</button>
                  </div>
                </div>
                <p style={{ margin: '8px 0 0', fontSize: 'var(--text-sm)' }}>{item.body}</p>
                <small className="ui-muted">{item.author ?? 'Admin'} · {timeAgo(item.created_at)}</small>
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

function AdminCatalogue({ data }: { data: AdminData }) {
  async function addSkill(event: React.FormEvent) {
    event.preventDefault();
    const form = event.currentTarget as HTMLFormElement;
    const formData = new FormData(form);
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      await api('/api/v1/admin/skills', {
        method: 'POST',
        body: { name: formData.get('name'), category: formData.get('category') || 'general', discipline: formData.get('discipline') || 'general' },
      });
      data.setNotice('Skill added to the catalogue.');
      form.reset();
    } catch (cause) {
      data.setError(describeError(cause, 'The skill could not be added.'));
    } finally { data.setBusy(false); }
  }

  return (
    <Panel title="Add a skill" kicker="Skills power roadmaps and role matching">
      <form className="ui-grid ui-grid--4" style={{ alignItems: 'end' }} onSubmit={addSkill}>
        <label className="ui-field"><label>Skill name</label><input className="ui-input" name="name" required placeholder="e.g. Kotlin" /></label>
        <label className="ui-field"><label>Category</label><input className="ui-input" name="category" placeholder="language, tool, framework" /></label>
        <label className="ui-field"><label>Discipline</label><input className="ui-input" name="discipline" placeholder="software, data, design" /></label>
        <button className="ui-btn ui-btn--primary" disabled={data.busy} type="submit">Add skill</button>
      </form>
      <p className="ui-muted" style={{ fontSize: 'var(--text-sm)', marginTop: 12 }}>
        Skills are attached to roles from the role catalogue. New skills are immediately available to roadmap generation.
      </p>
    </Panel>
  );
}

function AdminAudit({ data }: { data: AdminData }) {
  const { audit } = data;
  return (
    <Panel title="Audit log" kicker="Privileged actions">
      {audit.length === 0 ? <Empty title="No audit entries">Actions such as role changes and announcements appear here.</Empty> : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead><tr><th>Action</th><th>Resource</th><th>Actor</th><th>When</th></tr></thead>
            <tbody>
              {audit.map((entry) => (
                <tr key={entry.id}>
                  <td><strong>{entry.action}</strong></td>
                  <td>{entry.resource_type}</td>
                  <td>{entry.actor ?? 'System'}</td>
                  <td>{timeAgo(entry.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function AdminHealth({ data }: { data: AdminData }) {
  const { health } = data;
  if (!health) return <Empty title="No health data yet">Probes have not reported back yet.</Empty>;
  return (
    <Panel title="System health" kicker="Live checks">
      <div className="ui-grid ui-grid--3">
        <div className="ui-stat"><div className="ui-stat-label"><Database size={14} /> Database</div><div className="ui-stat-value">{health.database.status}</div><div className="ui-stat-note">{(health.database.sizeBytes / 1024 / 1024).toFixed(1)} MB · server {new Date(health.database.serverTime).toLocaleTimeString()}</div></div>
        <div className="ui-stat"><div className="ui-stat-label"><ServerCog size={14} /> AI service</div><div className="ui-stat-value">{health.aiService.status}</div><div className="ui-stat-note">Resume parsing and generation</div></div>
        <div className="ui-stat"><div className="ui-stat-label"><Users size={14} /> Active (7d)</div><div className="ui-stat-value">{health.engagement.active_users}</div><div className="ui-stat-note">{health.engagement.week_points} XP earned this week</div></div>
      </div>
      <div className="ui-divider" />
      <button className="ui-btn ui-btn--ghost" onClick={() => { void data.loadHealth(); }} type="button">Re-check now</button>
    </Panel>
  );
}

/* ── Console ──────────────────────────────────────────────────────────── */

export default function AdminConsole({ user, accessToken: _token, onSignOut }: { user: SessionUser; accessToken: string; onSignOut: () => void }) {
  const location = useLocation();
  const data = useAdminData();

  const nav: NavItem[] = ROUTES.navItems((section) => {
    switch (section.name) {
      case 'Overview': return { icon: <LayoutDashboard size={18} /> };
      case 'Users': return { icon: <Users size={18} />, badge: data.users.length };
      case 'Announcements': return { icon: <Megaphone size={18} />, badge: data.announcements.filter((item) => item.active).length };
      case 'Catalogue': return { icon: <BookOpen size={18} /> };
      case 'Audit': return { icon: <Activity size={18} /> };
      case 'System': return { icon: <ServerCog size={18} /> };
      default: return { icon: <LayoutDashboard size={18} /> };
    }
  });

  if (data.loading && !data.health) {
    return <ConsoleShell activePath={location.pathname} nav={nav} onSignOut={onSignOut} productName="placeprep.ai" subtitle="Platform administration" user={user} workspaceName="Platform admin">
      <Loading label="Loading platform state" />
    </ConsoleShell>;
  }

  return (
    <ConsoleShell
      activePath={location.pathname} nav={nav} onSignOut={onSignOut}
      productName="placeprep.ai" subtitle="Operate and moderate the whole platform" user={user} workspaceName="Platform admin"
      headerActions={<span className={`ui-chip ${data.health?.aiService.status === 'up' ? 'ui-chip--brand' : 'ui-chip--danger'}`}>AI {data.health?.aiService.status ?? 'unknown'}</span>}
    >
      {data.error && <Alert tone="error" title="Something went wrong" onRetry={() => { void data.loadHealth(); void data.loadUsers(); }}>{data.error}</Alert>}
      {data.notice && <Alert tone="success">{data.notice}</Alert>}

      <Routes>
        <Route index element={<AdminOverview data={data} />} />
        <Route path="users" element={<AdminUsers data={data} />} />
        <Route path="announcements" element={<AdminAnnouncements data={data} />} />
        <Route path="skills" element={<AdminCatalogue data={data} />} />
        <Route path="audit" element={<AdminAudit data={data} />} />
        <Route path="health" element={<AdminHealth data={data} />} />
        <Route path="*" element={<NotFound pathname={location.pathname} role={user.roles?.[0]} isSignedIn />} />
      </Routes>
    </ConsoleShell>
  );
}
