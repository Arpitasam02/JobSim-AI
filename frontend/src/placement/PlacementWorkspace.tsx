import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  LoaderCircle,
  Plus,
  RefreshCw,
  Users,
} from 'lucide-react';
import { apiRequest, formatDate, formatDateTime, titleCase } from '../shared/api';

type Institution = { id: string; name: string; domain: string | null; batches: number };
type Dashboard = {
  totals: { students: number; batches: number; resumeReady: number; atRisk: number };
  readiness: Array<{ bucket: string; students: number }>;
  weakestTopics: Array<{ topic: string; answers: number; accuracy: number }>;
  departments: Array<{ department: string; students: number; averageScore: number | null }>;
};
type Batch = { id: string; name: string; graduation_year: number | null; department: string | null; institution: string; students: number };
type Student = {
  id: string; name: string; email: string; cgpa: number | null; branch: string | null;
  graduation_year: number | null; batch: string | null; resume_score: number | null;
};
type Drive = {
  id: string; title: string; status: string; institution: string; job_title: string; company: string;
  applicants: number; offers: number; closes_at: string | null; minimum_cgpa: number | null;
};
type Assignment = {
  id: string; title: string; due_at: string | null; candidate: string; email: string;
  attempts: number; completed_at: string | null;
};

type Tab = 'overview' | 'students' | 'drives' | 'assignments';

const readinessLabels: Record<string, { label: string; tone: string }> = {
  ready: { label: 'Ready to apply', tone: 'mint' },
  almost: { label: 'Almost ready', tone: 'blue' },
  needs_work: { label: 'Needs work', tone: 'peach' },
  not_ready: { label: 'Not ready', tone: 'critical' },
  no_resume: { label: 'No resume yet', tone: 'neutral' },
};

function MetricCard({ label, value, detail, icon: Icon }: { label: string; value: string | number; detail: string; icon: typeof Users }) {
  return (
    <article className="metric-card">
      <div className="metric-head"><span>{label}</span><span className="metric-icon"><Icon size={16} /></span></div>
      <div className="score-line"><strong>{value}</strong></div>
      <div className="metric-foot"><span>{detail}</span></div>
    </article>
  );
}

export default function PlacementWorkspace({ accessToken }: { accessToken: string }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [institutions, setInstitutions] = useState<Institution[]>([]);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [drives, setDrives] = useState<Drive[]>([]);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  // Batch creation form
  const [newBatchName, setNewBatchName] = useState('');
  const [newBatchDepartment, setNewBatchDepartment] = useState('');
  // Bulk import form
  const [importBatchId, setImportBatchId] = useState('');
  const [importText, setImportText] = useState('');
  const [importResult, setImportResult] = useState<{ imported: number; skipped: number } | null>(null);

  async function loadAll() {
    setLoading(true);
    setError('');
    try {
      const [dashboardResult, batchResult, studentResult, driveResult, assignmentResult] = await Promise.all([
        apiRequest<Dashboard>('/api/v1/placement/dashboard', accessToken),
        apiRequest<{ batches: Batch[] }>('/api/v1/placement/batches', accessToken),
        apiRequest<{ students: Student[] }>('/api/v1/placement/students', accessToken),
        apiRequest<{ drives: Drive[] }>('/api/v1/placement/drives', accessToken),
        apiRequest<{ assignments: Assignment[] }>('/api/v1/placement/assignments', accessToken),
      ]);
      setDashboard(dashboardResult);
      setBatches(batchResult.batches ?? []);
      setStudents(studentResult.students ?? []);
      setDrives(driveResult.drives ?? []);
      setAssignments(assignmentResult.assignments ?? []);
      if (!importBatchId && batchResult.batches?.length) setImportBatchId(batchResult.batches[0].id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The placement office workspace could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const result = await apiRequest<{ institutions: Institution[] }>('/api/v1/placement/institutions', accessToken);
        if (active) setInstitutions(result.institutions ?? []);
      } catch {
        if (active) setInstitutions([]);
      }
    })();
    return () => { active = false; };
  }, [accessToken]);

  useEffect(() => { void loadAll(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [accessToken]);

  async function createBatch(event: React.FormEvent) {
    event.preventDefault();
    if (!institutions.length || !newBatchName.trim()) return;
    setBusy(true);
    setError('');
    try {
      await apiRequest('/api/v1/placement/batches', accessToken, {
        method: 'POST',
        body: JSON.stringify({
          institutionId: institutions[0].id,
          name: newBatchName.trim(),
          department: newBatchDepartment.trim() || null,
        }),
      });
      setNewBatchName('');
      setNewBatchDepartment('');
      setNotice('Batch created.');
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The batch could not be created.');
    } finally {
      setBusy(false);
    }
  }

  /** Parses the CSV textarea: email,name,cgpa,branch,graduationYear */
  const parsedImport = useMemo(() => {
    const rows = importText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => line.split(',').map((cell) => cell.trim()));
    const students = [];
    const problems = [];
    for (const [index, cells] of rows.entries()) {
      if (index === 0 && /e-?mail/i.test(cells[0] ?? '')) continue; // header row
      const [email, name, cgpa, branch, graduationYear] = cells;
      if (!email || !name) { problems.push(`Line ${index + 1}: email and name are required.`); continue; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { problems.push(`Line ${index + 1}: "${email}" is not a valid email.`); continue; }
      const numericCgpa = cgpa ? Number(cgpa) : null;
      if (numericCgpa !== null && (!Number.isFinite(numericCgpa) || numericCgpa < 0 || numericCgpa > 10)) {
        problems.push(`Line ${index + 1}: CGPA must be between 0 and 10.`);
        continue;
      }
      students.push({
        email, name,
        cgpa: numericCgpa,
        branch: branch || null,
        graduationYear: graduationYear ? Number(graduationYear) : null,
      });
    }
    return { students, problems };
  }, [importText]);

  async function importStudents(event: React.FormEvent) {
    event.preventDefault();
    if (!importBatchId || !parsedImport.students.length) return;
    setBusy(true);
    setError('');
    setImportResult(null);
    try {
      const result = await apiRequest<{ counts: { imported: number; skipped: number } }>(
        '/api/v1/placement/students/import', accessToken,
        { method: 'POST', body: JSON.stringify({ batchId: importBatchId, students: parsedImport.students }) },
      );
      setImportResult(result.counts);
      setImportText('');
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Students could not be imported.');
    } finally {
      setBusy(false);
    }
  }

  function exportStudents() {
    const header = 'name,email,cgpa,branch,graduation_year,batch,resume_score';
    const rows = students.map((student) => [
      student.name, student.email, student.cgpa ?? '', student.branch ?? '',
      student.graduation_year ?? '', student.batch ?? '', student.resume_score ?? '',
    ].map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'batch-readiness.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  const tabs: Array<{ id: Tab; label: string; count?: number }> = [
    { id: 'overview', label: 'Batch overview' },
    { id: 'students', label: 'Students', count: students.length },
    { id: 'drives', label: 'Drives', count: drives.length },
    { id: 'assignments', label: 'Assignments', count: assignments.length },
  ];

  return (
    <section className="role-workspace">
      <div className="resume-page-heading">
        <div>
          <div className="section-kicker">TRAINING &amp; PLACEMENT · {institutions.map((entry) => entry.name).join(', ') || 'NO INSTITUTION ASSIGNED'}</div>
          <h1>Run the placement drive with evidence.</h1>
          <p>Readiness is computed from analyzed resumes, practice attempts and recorded outcomes — never from protected attributes.</p>
        </div>
        <button className="date-button" onClick={() => { void loadAll(); }} type="button"><RefreshCw size={15} /> Refresh</button>
      </div>

      {error && <div className="resume-error" role="alert">{error}</div>}
      {notice && !error && (
        <div className="role-notice" role="status">
          <CheckCircle2 size={15} /> {notice}
          <button className="text-link" onClick={() => setNotice('')} type="button">Dismiss</button>
        </div>
      )}

      <nav className="role-tabs" aria-label="Placement office sections">
        {tabs.map((entry) => (
          <button
            className={`role-tab ${tab === entry.id ? 'role-tab-active' : ''}`}
            key={entry.id}
            onClick={() => { setTab(entry.id); setNotice(''); }}
            type="button"
          >
            {entry.label}
            {entry.count !== undefined && <span className="role-tab-count">{entry.count}</span>}
          </button>
        ))}
      </nav>

      {loading ? (
        <div className="workspace-loading"><LoaderCircle className="spinner" size={18} />Loading institution data</div>
      ) : tab === 'overview' ? (
        <>
          <section className="metrics-grid" aria-label="Batch summary">
            <MetricCard label="STUDENTS" value={dashboard?.totals.students ?? 0} detail={`${dashboard?.totals.batches ?? 0} batches tracked`} icon={Users} />
            <MetricCard label="RESUME READY" value={dashboard?.totals.resumeReady ?? 0} detail="Scored 80 or above" icon={CheckCircle2} />
            <MetricCard label="AT RISK" value={dashboard?.totals.atRisk ?? 0} detail="Below 60 with a resume" icon={AlertTriangle} />
          </section>

          <div className="role-grid-2">
            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">READINESS FUNNEL</div><h2>Where the batch stands</h2></div><span className="metric-icon"><BarChart3 size={16} /></span></div>
              {(dashboard?.readiness ?? []).length ? (
                <div className="role-bar-list">
                  {dashboard!.readiness.map((entry) => {
                    const meta = readinessLabels[entry.bucket] ?? { label: titleCase(entry.bucket), tone: 'neutral' };
                    const total = dashboard!.readiness.reduce((sum, row) => sum + row.students, 0) || 1;
                    return (
                      <div className="role-bar-row" key={entry.bucket}>
                        <div className="role-bar-meta"><span>{meta.label}</span><strong>{entry.students}</strong></div>
                        <div className="role-bar-track"><span style={{ width: `${Math.round((entry.students / total) * 100)}%` }} /></div>
                      </div>
                    );
                  })}
                </div>
              ) : <p className="resume-empty">No analyzed resumes yet. Import students and have them upload a resume.</p>}
            </section>

            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">WEAKEST TOPICS</div><h2>Practice accuracy by topic</h2></div></div>
              {(dashboard?.weakestTopics ?? []).length ? (
                <div className="role-bar-list">
                  {dashboard!.weakestTopics.map((topic) => (
                    <div className="role-bar-row" key={topic.topic}>
                      <div className="role-bar-meta"><span>{topic.topic}</span><strong>{Math.round(topic.accuracy)}%</strong></div>
                      <div className="role-bar-track"><span className={topic.accuracy < 60 ? 'tone-critical' : 'tone-ok'} style={{ width: `${Math.max(2, Math.round(topic.accuracy))}%` }} /></div>
                    </div>
                  ))}
                </div>
              ) : <p className="resume-empty">No practice attempts recorded for this batch yet.</p>}
            </section>
          </div>

          <section className="panel">
            <div className="section-heading"><div><div className="section-kicker">DEPARTMENT COMPARISON</div><h2>Average resume score by branch</h2></div></div>
            {(dashboard?.departments ?? []).length ? (
              <div className="role-table-wrap">
                <table className="role-table">
                  <thead><tr><th>Department</th><th>Students</th><th>Average score</th></tr></thead>
                  <tbody>
                    {dashboard!.departments.map((row) => (
                      <tr key={row.department}>
                        <td>{row.department}</td>
                        <td>{row.students}</td>
                        <td>{row.averageScore === null ? '—' : row.averageScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="resume-empty">Department averages appear once students have analyzed resumes.</p>}
          </section>
        </>
      ) : tab === 'students' ? (
        <>
          <div className="role-grid-2">
            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">BULK ONBOARD</div><h2>Import students</h2></div><span className="metric-icon"><Plus size={16} /></span></div>
              <form onSubmit={importStudents} className="role-form">
                <label>Batch
                  <select onChange={(event) => setImportBatchId(event.target.value)} value={importBatchId} required>
                    <option value="">Choose a batch</option>
                    {batches.map((batch) => <option key={batch.id} value={batch.id}>{batch.name} · {batch.institution}</option>)}
                  </select>
                </label>
                <label>Students (one per line: email, name, cgpa, branch, year)
                  <textarea
                    className="role-textarea"
                    onChange={(event) => setImportText(event.target.value)}
                    placeholder={'asha@example.test, Asha Patel, 8.4, Computer Science, 2026\nravi@example.test, Ravi Kumar, 7.1, IT, 2026'}
                    value={importText}
                  />
                </label>
                {parsedImport.problems.length > 0 && (
                  <ul className="role-problems">
                    {parsedImport.problems.slice(0, 5).map((problem) => <li key={problem}>{problem}</li>)}
                    {parsedImport.problems.length > 5 && <li>…and {parsedImport.problems.length - 5} more.</li>}
                  </ul>
                )}
                <div className="role-form-actions">
                  <span className="role-hint">{parsedImport.students.length} valid row{parsedImport.students.length === 1 ? '' : 's'} ready</span>
                  <button className="practice-button" disabled={busy || !importBatchId || !parsedImport.students.length} type="submit">
                    {busy ? <LoaderCircle className="spinner" size={15} /> : null} Import students
                  </button>
                </div>
                {importResult && (
                  <p className="role-hint" role="status">
                    Imported {importResult.imported}; skipped {importResult.skipped} existing account{importResult.skipped === 1 ? '' : 's'}.
                  </p>
                )}
              </form>
            </section>

            <section className="panel">
              <div className="section-heading"><div><div className="section-kicker">BATCHES</div><h2>Departments and years</h2></div><span className="metric-icon"><Building2 size={16} /></span></div>
              <form onSubmit={createBatch} className="role-form role-form-inline">
                <label>New batch name<input onChange={(event) => setNewBatchName(event.target.value)} placeholder="Class of 2027" required value={newBatchName} /></label>
                <label>Department<input onChange={(event) => setNewBatchDepartment(event.target.value)} placeholder="Computer Science" value={newBatchDepartment} /></label>
                <button className="practice-button" disabled={busy || !institutions.length} type="submit">Create batch</button>
              </form>
              {!institutions.length && <p className="role-hint">You have no institution scope yet, so batches cannot be created.</p>}
              <div className="role-chip-list">
                {batches.map((batch) => (
                  <span className="role-chip" key={batch.id}>
                    <strong>{batch.name}</strong> · {batch.department ?? 'General'} · {batch.students} students
                  </span>
                ))}
                {!batches.length && <p className="resume-empty">No batches yet.</p>}
              </div>
            </section>
          </div>

          <section className="panel">
            <div className="section-heading">
              <div><div className="section-kicker">ROSTER</div><h2>Your students</h2></div>
              <button className="date-button" disabled={!students.length} onClick={exportStudents} type="button"><Download size={15} /> Export CSV</button>
            </div>
            {students.length ? (
              <div className="role-table-wrap">
                <table className="role-table">
                  <thead><tr><th>Name</th><th>Email</th><th>CGPA</th><th>Branch</th><th>Batch</th><th>Resume score</th></tr></thead>
                  <tbody>
                    {students.map((student) => (
                      <tr key={student.id}>
                        <td>{student.name}</td>
                        <td>{student.email}</td>
                        <td>{student.cgpa ?? '—'}</td>
                        <td>{student.branch ?? '—'}</td>
                        <td>{student.batch ?? '—'}</td>
                        <td>{student.resume_score === null ? <span className="role-muted">Not analyzed</span> : Math.round(student.resume_score)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="resume-empty">No students yet. Import a roster to begin tracking readiness.</p>}
          </section>
        </>
      ) : tab === 'drives' ? (
        <section className="panel">
          <div className="section-heading"><div><div className="section-kicker">PLACEMENT DRIVES</div><h2>Jobs linked to your institution</h2></div><span className="metric-icon"><ClipboardList size={16} /></span></div>
          {drives.length ? (
            <div className="role-card-grid">
              {drives.map((drive) => (
                <article className="role-card" key={drive.id}>
                  <div className="role-card-top">
                    <strong>{drive.title}</strong>
                    <span className={`match-pill ${drive.status === 'open' ? 'mint' : drive.status === 'closed' ? 'peach' : 'blue'}`}>{titleCase(drive.status)}</span>
                  </div>
                  <p className="role-card-sub">{drive.company} · {drive.job_title}</p>
                  <dl className="role-stats">
                    <div><dt>Applicants</dt><dd>{drive.applicants}</dd></div>
                    <div><dt>Offers</dt><dd>{drive.offers}</dd></div>
                    <div><dt>Min CGPA</dt><dd>{drive.minimum_cgpa ?? '—'}</dd></div>
                    <div><dt>Closes</dt><dd>{formatDate(drive.closes_at)}</dd></div>
                  </dl>
                </article>
              ))}
            </div>
          ) : <p className="resume-empty">No drives linked yet. A drive connects a recruiter&apos;s job to your institution&apos;s eligible students.</p>}
        </section>
      ) : (
        <section className="panel">
          <div className="section-heading"><div><div className="section-kicker">ASSIGNMENTS</div><h2>Practice sent to students</h2></div></div>
          {assignments.length ? (
            <div className="role-table-wrap">
              <table className="role-table">
                <thead><tr><th>Assessment</th><th>Student</th><th>Due</th><th>Attempts</th><th>Completed</th></tr></thead>
                <tbody>
                  {assignments.map((assignment) => (
                    <tr key={assignment.id}>
                      <td>{assignment.title}</td>
                      <td>{assignment.candidate}</td>
                      <td>{formatDate(assignment.due_at)}</td>
                      <td>{assignment.attempts}</td>
                      <td>{assignment.completed_at ? formatDateTime(assignment.completed_at) : <span className="role-muted">Pending</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="resume-empty">No assessments assigned yet.</p>}
        </section>
      )}
    </section>
  );
}
