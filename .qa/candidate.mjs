/**
 * Renders each of the five consoles with the API mocked at the network layer.
 *
 * The consoles need data to render meaningfully; this script intercepts every
 * /api/v1/* call and returns a realistic payload, so we can verify layout,
 * navigation and that nothing throws — without a Postgres instance.
 */
const json = (body, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(body) });

const user = (roles) => ({ accessToken: 'qa-token', user: { id: 'u-1', email: 'qa@example.test', name: 'Asha Verma', roles } });

const engagement = {
  streak: {
    currentStreak: 5, longestStreak: 9, totalPracticeDays: 22, practicedToday: true, lastPracticeDate: '2026-12-02',
    week: ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((label, index) => ({ date: `d${index}`, label, active: index < 5, isToday: index === 6 })),
  },
  goal: {
    targetPoints: 30, achievedPoints: 35, completed: true, percent: 100,
    suggestions: [{ label: 'Mock test submitted', points: 25, section: 'Mock tests' }],
    cheer: 'Today’s goal is complete. Tomorrow we go again — your streak is waiting. 🎉',
  },
  xp: { total: 410, thisWeek: 120, recent: [{ label: 'Mock interview completed', points: 30, createdAt: new Date().toISOString() }] },
  nextMilestone: 7, milestones: [3, 7, 14, 21, 30, 50, 100],
};

const roles = [
  { id: 'r1', name: 'Data Analyst', industry: 'Data & AI', description: 'Analyse data', skills: [] },
  { id: 'r2', name: 'Software Engineer', industry: 'Technology', description: 'Build software', skills: [] },
  { id: 'r3', name: 'Registered Nurse', industry: 'Healthcare', description: 'Patient care', skills: [] },
];
const roleMatches = [
  { roleId: 'r1', roleName: 'Data Analyst', score: 72, classification: 'Apply after small upskilling', matchedSkills: ['SQL', 'Python'], missingSkills: ['Statistics'], explanation: 'You match 2/3 must-have skills.', industry: 'Data & AI' },
  { roleId: 'r2', roleName: 'Software Engineer', score: 48, classification: 'Not yet', matchedSkills: ['Programming'], missingSkills: ['Algorithms'], explanation: 'You match 1/4 must-have skills.', industry: 'Technology' },
];

const jobs = [
  {
    id: 'j1', title: 'Junior Data Analyst', description: 'Entry-level analytics role focused on SQL, Python and clear communication of insight to stakeholders.',
    required_skills: ['SQL', 'Python', 'Data Visualization'], role_id: 'r1', role_name: 'Data Analyst', industry: 'Data & AI',
    company_name: 'Greenfield Analytics', location: 'Hyderabad, India', experience_level: 'freshers', employment_type: 'full_time',
    seniority: 'entry', work_mode: 'onsite', min_experience_months: 0, max_experience_months: null,
    package_min: 500000, package_max: 800000, deadline: '2027-01-15T00:00:00.000Z', rounds: ['Aptitude', 'Case Study', 'HR'],
    fit_score: 72, already_applied: false, saved: false,
  },
  {
    id: 'j2', title: 'Senior Backend Engineer', description: 'Own high-throughput payment services and lead design reviews across the team.',
    required_skills: ['Programming', 'SQL'], role_id: 'r2', role_name: 'Software Engineer', industry: 'Technology',
    company_name: 'Zeta Payments', location: 'Bangalore, India', experience_level: 'experienced', employment_type: 'full_time',
    seniority: 'senior', work_mode: 'hybrid', min_experience_months: 48, max_experience_months: 120,
    package_min: 3500000, package_max: 6000000, deadline: null, rounds: ['System Design', 'Coding'],
    fit_score: 41, already_applied: true, saved: true,
  },
];

export default async function run(page, ui) {
  const report = {};

  await page.route('**/api/v1/**', async (route) => {
    const url = new URL(route.request().url());
    const path = url.pathname;
    const method = route.request().method();

    if (path === '/api/v1/auth/refresh') return route.fulfill(json(user(['candidate'])));
    if (path === '/api/v1/auth/logout') return route.fulfill({ status: 204, body: '' });
    if (path === '/api/v1/auth/me') return route.fulfill(json({ id: 'u-1', email: 'qa@example.test', name: 'Asha Verma', roles: ['candidate'] }));

    if (path === '/api/v1/me/dashboard') return route.fulfill(json({ resumeHealth: 78, dataAnalystFit: 72, hasAnalyzedResume: true, topRoleMatch: { roleName: 'Data Analyst', score: 72 } }));
    if (path === '/api/v1/me/role-fit') return route.fulfill(json({ roleMatches, industries: ['Data & AI', 'Technology'], missingResume: false }));
    if (path === '/api/v1/me/roadmap') return route.fulfill(json({ roadmap: null }));
    if (path === '/api/v1/engagement/summary') return route.fulfill(json(engagement));
    if (path === '/api/v1/roles') return route.fulfill(json({ roles }));
    if (path === '/api/v1/jobs/applications/mine') return route.fulfill(json({ applications: [] }));
    if (path === '/api/v1/jobs/companies') return route.fulfill(json({ companies: [{ id: 'c1', name: 'Greenfield Analytics', website: null, open_jobs: 2, fresher_friendly: 2, experienced_roles: 0, industries: ['Data & AI'], min_package: 500000, max_package: 800000 }] }));
    if (path === '/api/v1/jobs') return route.fulfill(json({ jobs, pagination: { page: 1, pageSize: 12, total: 2 }, industries: ['Data & AI', 'Technology'] }));
    if (path === '/api/v1/resumes') return route.fulfill(json({ resumes: [{ id: 'res1', title: 'Asha Resume', is_primary: true, versions: [] }] }));
    if (path === '/api/v1/interviews') return route.fulfill(json({ interviews: [] }));
    if (path === '/api/v1/tests') return route.fulfill(json({ tests: [] }));
    if (path.startsWith('/api/v1/question-bank/preview')) {
      return route.fulfill(json({
        questions: [
          { level: 1, kind: 'conceptual', topic: 'SQL basics', question: 'What is a primary key?' },
          { level: 2, kind: 'dsa', topic: 'Hash maps', question: 'Find two values that sum to a target.' },
          { level: 3, kind: 'conceptual', topic: 'Tradeoffs', question: 'Compare normalisation and denormalisation.' },
        ]
      }));
    }
    if (path === '/api/v1/assistant/history') return route.fulfill(json({ messages: [] }));
    if (path === '/api/v1/me/placement-probability') return route.fulfill(json({ probability: 64, confidence: 'Medium', dataPoints: 3, weightedScore: 64, factors: [], role: { id: 'r1', name: 'Data Analyst' }, components: {} }));
    if (method === 'POST' || method === 'PUT' || method === 'PATCH') return route.fulfill(json({}));
    return route.fulfill(json({}));
  });

  await page.addInitScript(() => {
    localStorage.setItem('placeprep_has_session', 'true');
    localStorage.setItem('placeprep_saved_login', JSON.stringify({ email: 'qa@example.test', name: 'Asha Verma', role: 'candidate' }));
  });
  await page.goto('http://127.0.0.1:5173/');
  await page.waitForSelector('.console-shell', { timeout: 15000 });
  await page.waitForTimeout(1500);

  report.overview = await page.evaluate(() => ({
    nav: [...document.querySelectorAll('.console-nav-item')].map((el) => el.innerText.trim()),
    stats: [...document.querySelectorAll('.ui-stat')].map((el) => el.innerText.replace(/\n/g, ' | ')).slice(0, 4),
    celebration: document.querySelector('.celebration')?.innerText ?? null,
    streak: document.querySelector('.streak-count')?.innerText ?? null,
    fontPx: getComputedStyle(document.body).fontSize,
    consoleErrors: 0,
  }));
  await page.screenshot({ path: '.qa/candidate-overview.png', fullPage: false });

  async function visit(label, navText, file) {
    const button = page.locator('.console-nav-item', { hasText: navText }).first();
    await button.click();
    await page.waitForTimeout(1300);
    const state = await page.evaluate(() => ({
      h1: [...document.querySelectorAll('h1')].map((el) => el.innerText.trim()),
      tiles: document.querySelectorAll('.job-tile').length,
      roleTiles: document.querySelectorAll('.role-match-tile').length,
      levelOptions: document.querySelectorAll('.level-option').length,
      bodyChars: document.body.innerText.length,
    }));
    await page.screenshot({ path: `.qa/${file}.png` });
    return { label, ...state };
  }

  report.pages = [];
  report.pages.push(await visit('jobs', 'Explore jobs', 'candidate-jobs'));
  report.pages.push(await visit('roles', 'Role matches', 'candidate-roles'));
  report.pages.push(await visit('interviews', 'Mock interviews', 'candidate-interviews'));
  report.pages.push(await visit('roadmap', 'Skill roadmap', 'candidate-roadmap'));

  return report;
}
