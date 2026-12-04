import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import {
  BookOpen, Building2, CalendarClock, GraduationCap, LayoutDashboard, LoaderCircle, Plus, Target, TrendingUp, Users,
} from 'lucide-react';
import type { SessionUser } from '../shared/session';
import { api, describeError, formatDate } from '../shared/client';
import { Alert, ConsoleShell, Empty, Loading, Meter, Panel, Stat, type NavItem } from '../shared/ui';
import { createSectionRouting } from '../shared/sections';
import NotFound from '../shared/NotFound';

/**
 * URL contract for the placement-team space.
 *   /placement               Overview
 *   /placement/students      Students
 *   /placement/batches       Batches
 *   /placement/drives        Placement drives
 *   /placement/assignments   Assigned tests
 *   /placement/outcomes      Outcomes
 */
const ROUTES = createSectionRouting('/placement', [
  { name: 'Overview', label: 'Overview', end: true },
  { name: 'Students', slug: 'students' },
  { name: 'Batches', slug: 'batches' },
  { name: 'Drives', slug: 'drives', label: 'Placement drives' },
  { name: 'Assignments', slug: 'assignments', label: 'Assigned tests' },
  { name: 'Outcomes', slug: 'outcomes' },
]);

type Institution = { id: string; name: string; domain: string | null; batches: number };
type Dashboard = {
  totals: { students: number; batches: number; resumeReady: number; atRisk: number };
  readiness: Array<{ bucket: string; students: number }>;
  weakestTopics: Array<{ topic: string; answers: number; accuracy: number }>;
  departments: Array<{ department: string; students: number; averageScore: number | null }>;
};
type Batch = { id: string; name: string; graduation_year: number | null; department: string | null; institution: string; students: number };
type Student = { id: string; name: string; email: string; cgpa: number | null; branch: string | null; graduation_year: number | null; batch: string | null; resumeScore: number | null };
type Drive = {
  id: string; title: string; status: string; minimum_cgpa: number | null; eligible_branches: string[];
  graduation_years: number[]; opens_at: string | null; closes_at: string | null; institution: string;
  job_title: string; company: string; applicants: number; offers: number;
};
type AvailableJob = { id: string; title: string; company: string; location: string | null; experience_level: string; industry: string | null; package_min: number | null; package_max: number | null };
type Outcome = { id: string; outcome: string; recorded_at: string; candidate: string; job_title: string | null; company: string | null };
type Assignment = { id: string; title: string; due_at: string | null; candidate: string; email: string; attempts: number; completed_at: string | null };

const bucketLabels: Record<string, string> = {
  ready: 'Ready', almost: 'Almost ready', needs_work: 'Needs work', not_ready: 'Not ready', no_resume: 'No resume yet',
};

/** Accepts "email,name,cgpa,branch,year" per line, with or without a header row. */
function parseCsv(text: string) {
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const cells = line.split(',').map((cell) => cell.trim());
    const looksLikeHeader = /email/i.test(cells[0] ?? '');
    const row = looksLikeHeader ? null : cells;
    if (!row) return null;
    const [email, name, cgpa, branch, year] = row;
    if (!email || !name) return null;
    return {
      email, name,
      cgpa: cgpa && !Number.isNaN(Number(cgpa)) ? Number(cgpa) : null,
      branch: branch || null,
      graduationYear: year && !Number.isNaN(Number(year)) ? Number(year) : null,
    };
  }).filter((row): row is NonNullable<typeof row> => row !== null);
}

/** Everything the placement screens read, loaded once by the shell. */
function usePlacementData() {
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [drives, setDrives] = useState<Drive[]>([]);
  const [availableJobs, setAvailableJobs] = useState<AvailableJob[]>([]);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [inst, dash, batchResult, studentResult, driveResult, jobResult, outcomeResult, assignmentResult] = await Promise.all([
        api<{ institutions: Institution[] }>('/api/v1/placement/institutions'),
        api<Dashboard>('/api/v1/placement/dashboard'),
        api<{ batches: Batch[] }>('/api/v1/placement/batches'),
        api<{ students: Student[] }>('/api/v1/placement/students?pageSize=100'),
        api<{ drives: Drive[] }>('/api/v1/placement/drives'),
        api<{ jobs: AvailableJob[] }>('/api/v1/placement/available-jobs').catch(() => ({ jobs: [] })),
        api<{ outcomes: Outcome[] }>('/api/v1/placement/outcomes').catch(() => ({ outcomes: [] })),
        api<{ assignments: Assignment[] }>('/api/v1/placement/assignments').catch(() => ({ assignments: [] })),
      ]);
      setInstitutions(inst.institutions ?? []);
      setDashboard(dash);
      setBatches(batchResult.batches ?? []);
      setStudents(studentResult.students ?? []);
      setDrives(driveResult.drives ?? []);
      setAvailableJobs(jobResult.jobs ?? []);
      setOutcomes(outcomeResult.outcomes ?? []);
      setAssignments(assignmentResult.assignments ?? []);
    } catch (cause) {
      setError(describeError(cause, 'Placement office data could not be loaded.'));
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return {
    institutions, dashboard, batches, students, drives, availableJobs, outcomes, assignments,
    loading, error, notice, busy, load,
    setError, setNotice, setBusy,
  };
}

type PlacementData = ReturnType<typeof usePlacementData>;

/* ── Overview ─────────────────────────────────────────────────────────── */

function PlacementOverview({ data }: { data: PlacementData }) {
  const { dashboard, drives } = data;
  if (!dashboard) return <Empty title="No dashboard yet">Your institution snapshot appears once students are imported.</Empty>;
  return (
    <>
      <div className="ui-grid ui-grid--4">
        <Stat label="Students" value={dashboard.totals.students} note={`${dashboard.totals.batches} batches`} icon={<Users size={14} />} />
        <Stat label="Resume ready" value={dashboard.totals.resumeReady} note="Scored 80+ and ready to apply" tone="brand" icon={<BookOpen size={14} />} />
        <Stat label="At risk" value={dashboard.totals.atRisk} note="Scored below 60 — schedule a review" tone="accent" icon={<Target size={14} />} />
        <Stat label="Open drives" value={drives.filter((drive) => drive.status === 'open').length} note={`${drives.length} total`} icon={<Building2 size={14} />} />
      </div>

      <div className="ui-grid ui-grid--2">
        <Panel title="Resume readiness" kicker="Institution snapshot">
          {dashboard.readiness.length === 0 ? <Empty title="No students yet">Import students in Batches to begin.</Empty> : (
            <div className="ui-stack" style={{ gap: 14 }}>
              {dashboard.readiness.map((bucket) => (
                <div key={bucket.bucket}>
                  <div className="ui-progress-label"><span>{bucketLabels[bucket.bucket] ?? bucket.bucket}</span><span>{bucket.students}</span></div>
                  <Meter value={(bucket.students / Math.max(1, dashboard.totals.students)) * 100} accent={bucket.bucket === 'ready'} />
                </div>
              ))}
            </div>
          )}
        </Panel>
        <Panel title="Weakest topics" kicker="From mock tests">
          {dashboard.weakestTopics.length === 0 ? <Empty title="No test data yet">Assign assessments to collect topic-level accuracy.</Empty> : (
            <div className="ui-stack" style={{ gap: 14 }}>
              {dashboard.weakestTopics.map((topic) => (
                <div key={topic.topic}>
                  <div className="ui-progress-label"><span>{topic.topic}</span><span>{Math.round(topic.accuracy)}% accuracy</span></div>
                  <Meter accent value={topic.accuracy} />
                  <div className="ui-muted" style={{ fontSize: 'var(--text-xs)' }}>{topic.answers} answers</div>
                </div>
              ))}
            </div>
          )}
        </Panel>
      </div>

      <Panel title="Department performance" kicker="Average resume score">
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead><tr><th>Department</th><th>Students</th><th>Average score</th><th>Health</th></tr></thead>
            <tbody>
              {dashboard.departments.map((department) => (
                <tr key={department.department}>
                  <td><strong>{department.department}</strong></td>
                  <td>{department.students}</td>
                  <td>{department.averageScore !== null ? `${department.averageScore}%` : '—'}</td>
                  <td style={{ width: '40%' }}><Meter accent value={department.averageScore ?? 0} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </>
  );
}

/* ── Students ─────────────────────────────────────────────────────────── */

function PlacementStudents({ data }: { data: PlacementData }) {
  const { students } = data;

  async function recordOutcome(student: Student, outcome: string) {
    data.setError(''); data.setNotice('');
    try {
      await api('/api/v1/placement/outcomes', { method: 'POST', body: { candidateId: student.id, outcome } });
      data.setNotice(`Outcome "${outcome}" recorded for ${student.name}.`);
      void data.load();
    } catch (cause) {
      data.setError(describeError(cause, 'The outcome could not be recorded.'));
    }
  }

  return (
    <Panel title="Student roster" kicker={`${students.length} students`} description="Every candidate in your institution and their latest resume health.">
      {students.length === 0 ? <Empty title="No students yet">Import a batch to add students.</Empty> : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead><tr><th>Name</th><th>Branch</th><th>CGPA</th><th>Batch</th><th>Resume score</th><th>Record outcome</th></tr></thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td><strong>{student.name}</strong><br /><small className="ui-muted">{student.email}</small></td>
                  <td>{student.branch ?? '—'}</td>
                  <td>{student.cgpa ?? '—'}</td>
                  <td>{student.batch ?? 'Unassigned'}</td>
                  <td>{student.resumeScore !== null ? <span className={`ui-chip ${student.resumeScore >= 75 ? 'ui-chip--brand' : student.resumeScore >= 60 ? 'ui-chip--accent' : 'ui-chip--danger'}`}>{student.resumeScore}%</span> : <span className="ui-chip">No resume</span>}</td>
                  <td>
                    <select className="ui-select" style={{ fontSize: 'var(--text-xs)', padding: '6px 8px' }} onChange={(event) => { if (event.target.value) { void recordOutcome(student, event.target.value); event.target.value = ''; } }} defaultValue="">
                      <option value="">Choose…</option>
                      {['applied', 'oa_cleared', 'interview_cleared', 'offer', 'rejected'].map((outcome) => <option key={outcome} value={outcome}>{outcome}</option>)}
                    </select>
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

/* ── Batches ──────────────────────────────────────────────────────────── */

function PlacementBatches({ data }: { data: PlacementData }) {
  const { batches, institutions } = data;
  const [batchForm, setBatchForm] = useState({ name: '', graduationYear: String(new Date().getFullYear() + 4), department: '' });
  const [csv, setCsv] = useState('');
  const [csvBatch, setCsvBatch] = useState('');

  async function createBatch(event: React.FormEvent) {
    event.preventDefault();
    if (!institutions[0]) return;
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      await api('/api/v1/placement/batches', {
        method: 'POST',
        body: {
          institutionId: institutions[0].id,
          name: batchForm.name,
          graduationYear: Number(batchForm.graduationYear) || null,
          department: batchForm.department || null,
        },
      });
      data.setNotice('Batch created.');
      setBatchForm({ name: '', graduationYear: String(new Date().getFullYear() + 4), department: '' });
      void data.load();
    } catch (cause) {
      data.setError(describeError(cause, 'The batch could not be created.'));
    } finally { data.setBusy(false); }
  }

  async function importCsv(event: React.FormEvent) {
    event.preventDefault();
    if (!csvBatch) { data.setError('Choose the batch these students belong to first.'); return; }
    const rows = parseCsv(csv);
    if (rows.length === 0) { data.setError('Paste one student per line as: email,name,cgpa,branch,graduation year'); return; }
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      const result = await api<{ imported: number; skipped: number }>('/api/v1/placement/import', {
        method: 'POST', body: { batchId: csvBatch, students: rows },
      });
      data.setNotice(`Imported ${result.imported} students${result.skipped ? `, skipped ${result.skipped} already enrolled` : ''}.`);
      setCsv('');
      void data.load();
    } catch (cause) {
      data.setError(describeError(cause, 'The import could not be completed.'));
    } finally { data.setBusy(false); }
  }

  return (
    <>
      <Panel title="Create a batch" kicker="Graduating cohort">
        <form className="ui-grid ui-grid--3" onSubmit={createBatch} style={{ alignItems: 'end' }}>
          <label className="ui-field"><label>Batch name</label><input className="ui-input" required onChange={(event) => setBatchForm({ ...batchForm, name: event.target.value })} placeholder="Class of 2028" value={batchForm.name} /></label>
          <label className="ui-field"><label>Graduation year</label><input className="ui-input" type="number" onChange={(event) => setBatchForm({ ...batchForm, graduationYear: event.target.value })} value={batchForm.graduationYear} /></label>
          <label className="ui-field"><label>Department</label><input className="ui-input" onChange={(event) => setBatchForm({ ...batchForm, department: event.target.value })} placeholder="Computer Science" value={batchForm.department} /></label>
          <button className="ui-btn ui-btn--primary" disabled={data.busy} type="submit">{data.busy ? <LoaderCircle className="spinner" size={15} /> : <Plus size={15} />} Create batch</button>
        </form>
      </Panel>
      <Panel title="Bulk import students" kicker="Paste a CSV" description="One student per line: email,name,cgpa,branch,graduation year — a header row is fine, extra columns are ignored.">
        <form className="ui-stack" onSubmit={importCsv}>
          <label className="ui-field"><label>Target batch</label>
            <select className="ui-select" required value={csvBatch} onChange={(event) => setCsvBatch(event.target.value)}>
              <option value="">Choose a batch…</option>
              {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} · {batch.department ?? 'General'}</option>)}
            </select>
          </label>
          <textarea className="ui-input" rows={6} value={csv} placeholder={'aisha@example.edu,Aisha Khan,8.4,Computer Science,2028\nrahul@example.edu,Rahul Verma,7.9,Electronics,2028'} onChange={(event) => setCsv(event.target.value)} style={{ fontFamily: 'var(--font-mono, monospace)', fontSize: 'var(--text-xs)' }} />
          <button className="ui-btn ui-btn--primary" disabled={data.busy} type="submit"><Plus size={15} /> Import {parseCsv(csv).length || ''} students</button>
        </form>
      </Panel>
      <Panel title="Your batches" kicker={`${batches.length} cohorts`}>
        <div className="ui-grid ui-grid--3">
          {batches.map((batch) => (
            <div className="ui-stat" key={batch.id}>
              <div className="ui-stat-label"><GraduationCap size={14} /> {batch.department ?? 'General'}</div>
              <div className="ui-stat-value">{batch.students}<small> students</small></div>
              <div className="ui-stat-note">{batch.name} · graduating {batch.graduation_year ?? '—'}</div>
            </div>
          ))}
        </div>
      </Panel>
    </>
  );
}

/* ── Drives ───────────────────────────────────────────────────────────── */

function PlacementDrives({ data }: { data: PlacementData }) {
  const { drives, availableJobs, institutions } = data;
  const [driveForm, setDriveForm] = useState({ jobId: '', title: '', minimumCgpa: '', status: 'open' });

  async function createDrive(event: React.FormEvent) {
    event.preventDefault();
    if (!institutions[0] || !driveForm.jobId) return;
    data.setBusy(true); data.setError(''); data.setNotice('');
    try {
      const job = availableJobs.find((item) => item.id === driveForm.jobId);
      await api('/api/v1/placement/drives', {
        method: 'POST',
        body: {
          institutionId: institutions[0].id,
          jobId: driveForm.jobId,
          title: driveForm.title || `${job?.company ?? 'Company'} drive`,
          minimumCgpa: driveForm.minimumCgpa ? Number(driveForm.minimumCgpa) : null,
          eligibleBranches: [],
          graduationYears: [],
          status: driveForm.status,
        },
      });
      data.setNotice('Drive created. Students in the batch can now see it.');
      setDriveForm({ jobId: '', title: '', minimumCgpa: '', status: 'open' });
      void data.load();
    } catch (cause) {
      data.setError(describeError(cause, 'The drive could not be created.'));
    } finally { data.setBusy(false); }
  }

  return (
    <>
      <Panel title="Launch a drive" kicker="Turn a live job into a campus drive">
        <form className="ui-grid ui-grid--3" onSubmit={createDrive} style={{ alignItems: 'end' }}>
          <label className="ui-field"><label>Live job</label>
            <select className="ui-select" required onChange={(event) => setDriveForm({ ...driveForm, jobId: event.target.value })} value={driveForm.jobId}>
              <option value="">Choose a job</option>
              {availableJobs.map((job) => <option key={job.id} value={job.id}>{job.title} · {job.company}</option>)}
            </select>
          </label>
          <label className="ui-field"><label>Drive title</label><input className="ui-input" onChange={(event) => setDriveForm({ ...driveForm, title: event.target.value })} placeholder="Campus drive 2028" value={driveForm.title} /></label>
          <label className="ui-field"><label>Minimum CGPA</label><input className="ui-input" max={10} min={0} step="0.01" type="number" onChange={(event) => setDriveForm({ ...driveForm, minimumCgpa: event.target.value })} value={driveForm.minimumCgpa} /></label>
          <button className="ui-btn ui-btn--primary" disabled={data.busy} type="submit">{data.busy ? <LoaderCircle className="spinner" size={15} /> : <Plus size={15} />} Create drive</button>
        </form>
      </Panel>
      <Panel title="Drive schedule" kicker={`${drives.length} drives`}>
        {drives.length === 0 ? <Empty title="No drives yet">Create one from a live job to start the placement cycle.</Empty> : (
          <div className="ui-grid ui-grid--2">
            {drives.map((drive) => (
              <div className="ui-panel" key={drive.id} style={{ padding: 18 }}>
                <div className="ui-inline" style={{ justifyContent: 'space-between' }}>
                  <div><strong>{drive.title}</strong><div className="ui-muted" style={{ fontSize: 'var(--text-xs)' }}>{drive.company} · {drive.job_title}</div></div>
                  <span className={`ui-chip ${drive.status === 'open' ? 'ui-chip--brand' : ''}`}>{drive.status}</span>
                </div>
                <div className="ui-inline" style={{ margin: '10px 0' }}>
                  <span className="ui-chip"><Users size={11} /> {drive.applicants} applicants</span>
                  <span className="ui-chip ui-chip--brand"><TrendingUp size={11} /> {drive.offers} offers</span>
                  {drive.minimum_cgpa !== null && <span className="ui-chip">CGPA ≥ {drive.minimum_cgpa}</span>}
                  {drive.closes_at && <span className="ui-chip"><CalendarClock size={11} /> closes {formatDate(drive.closes_at)}</span>}
                </div>
                <Meter accent value={drive.applicants ? Math.min(100, (drive.offers / drive.applicants) * 100) : 0} />
              </div>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}

/* ── Assignments + outcomes ───────────────────────────────────────────── */

function PlacementAssignments({ data }: { data: PlacementData }) {
  const { assignments } = data;
  return (
    <Panel title="Assigned tests" kicker={`${assignments.length} assignments`} description="Tests your cell pushed to students, with completion status.">
      {assignments.length === 0 ? <Empty title="No assignments yet">Assign a published assessment to a batch to start tracking completions.</Empty> : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead><tr><th>Test</th><th>Student</th><th>Due</th><th>Attempts</th><th>Status</th></tr></thead>
            <tbody>
              {assignments.slice(0, 100).map((assignment) => (
                <tr key={`${assignment.id}-${assignment.email}`}>
                  <td><strong>{assignment.title}</strong></td>
                  <td>{assignment.candidate}</td>
                  <td>{formatDate(assignment.due_at)}</td>
                  <td>{assignment.attempts}</td>
                  <td>{assignment.completed_at ? <span className="ui-chip ui-chip--brand">Completed</span> : <span className="ui-chip ui-chip--accent">Pending</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function PlacementOutcomes({ data }: { data: PlacementData }) {
  const { outcomes } = data;
  return (
    <Panel title="Placement outcomes" kicker={`${outcomes.length} records`} description="Every recorded outcome, from application to offer.">
      {outcomes.length === 0 ? <Empty title="No outcomes recorded">Record outcomes from the Students tab as the cycle progresses.</Empty> : (
        <div className="ui-table-wrap">
          <table className="ui-table">
            <thead><tr><th>Candidate</th><th>Company</th><th>Job</th><th>Outcome</th><th>Date</th></tr></thead>
            <tbody>
              {outcomes.map((outcome) => (
                <tr key={outcome.id}>
                  <td><strong>{outcome.candidate}</strong></td>
                  <td>{outcome.company ?? '—'}</td>
                  <td>{outcome.job_title ?? '—'}</td>
                  <td><span className={`ui-chip ${outcome.outcome === 'offer' ? 'ui-chip--brand' : outcome.outcome === 'rejected' ? 'ui-chip--danger' : ''}`}>{outcome.outcome}</span></td>
                  <td>{formatDate(outcome.recorded_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/* ── Console ──────────────────────────────────────────────────────────── */

export default function PlacementConsole({ user, accessToken: _token, onSignOut }: { user: SessionUser; accessToken: string; onSignOut: () => void }) {
  const location = useLocation();
  const data = usePlacementData();

  const nav: NavItem[] = ROUTES.navItems((section) => {
    switch (section.name) {
      case 'Overview': return { icon: <LayoutDashboard size={18} /> };
      case 'Students': return { icon: <Users size={18} />, badge: data.students.length };
      case 'Batches': return { icon: <GraduationCap size={18} />, badge: data.batches.length };
      case 'Drives': return { icon: <Building2 size={18} />, badge: data.drives.length };
      case 'Assignments': return { icon: <BookOpen size={18} /> };
      case 'Outcomes': return { icon: <TrendingUp size={18} /> };
      default: return { icon: <LayoutDashboard size={18} /> };
    }
  });

  const screens: Record<string, React.ReactNode> = {
    Overview: <PlacementOverview data={data} />,
    Students: <PlacementStudents data={data} />,
    Batches: <PlacementBatches data={data} />,
    Drives: <PlacementDrives data={data} />,
    Assignments: <PlacementAssignments data={data} />,
    Outcomes: <PlacementOutcomes data={data} />,
  };

  if (data.loading && !data.dashboard) {
    return <ConsoleShell activePath={location.pathname} nav={nav} onSignOut={onSignOut} productName="placeprep.ai" subtitle="Placement cell workspace" user={user} workspaceName="Placement team">
      <Loading label="Loading your institution" />
    </ConsoleShell>;
  }

  if (!data.institutions.length) {
    return <ConsoleShell activePath={location.pathname} nav={nav} onSignOut={onSignOut} productName="placeprep.ai" subtitle="Placement cell workspace" user={user} workspaceName="Placement team">
      <Empty title="No institution linked yet">A platform admin needs to connect your account to an institution before you can manage students.</Empty>
    </ConsoleShell>;
  }

  return (
    <ConsoleShell
      activePath={location.pathname} nav={nav} onSignOut={onSignOut}
      productName="placeprep.ai" subtitle={`Placement cell · ${data.institutions.map((item) => item.name).join(', ')}`} user={user} workspaceName="Placement team"
      headerActions={<span className="ui-chip ui-chip--brand">{data.institutions.length} institution{data.institutions.length === 1 ? '' : 's'}</span>}
    >
      {data.error && <Alert tone="error" title="Something went wrong" onRetry={() => { void data.load(); }}>{data.error}</Alert>}
      {data.notice && <Alert tone="success">{data.notice}</Alert>}

      <Routes>
        <Route index element={screens.Overview} />
        <Route path="students" element={screens.Students} />
        <Route path="batches" element={screens.Batches} />
        <Route path="drives" element={screens.Drives} />
        <Route path="assignments" element={screens.Assignments} />
        <Route path="outcomes" element={screens.Outcomes} />
        <Route path="*" element={<NotFound pathname={location.pathname} role={user.roles?.[0]} isSignedIn />} />
      </Routes>
    </ConsoleShell>
  );
}
