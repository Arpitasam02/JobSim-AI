import { chromium } from '@playwright/test';
import fs from 'node:fs';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:5173';
const PASSWORD = 'PlacePrep-Dev-2026!';
const OUT = '.qa/routing';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
};

const ROLES = {
  candidate: {
    email: 'candidate.1@example.test', home: '/candidate', login: '/candidate/login',
    pages: { '/candidate': /Good (morning|afternoon|evening)|Today|progress/i, '/candidate/resume': /resume/i, '/candidate/roles': /role/i, '/candidate/roadmap': /roadmap/i, '/candidate/tests': /test/i, '/candidate/interviews': /interview/i, '/candidate/jobs': /Explore jobs/i, '/candidate/probability': /outlook|probability/i },
    navLabel: 'Explore jobs', navPath: '/candidate/jobs',
  },
  recruiter: {
    email: 'recruiter.1@example.test', home: '/recruiter', login: '/recruiter/login',
    pages: { '/recruiter': /Open roles|Pipeline/i, '/recruiter/jobs': /Your job postings|No jobs/i, '/recruiter/jobs/new': /Post a new job|No company/i, '/recruiter/applicants': /Applicant pipeline/i, '/recruiter/analytics': /Stage distribution|Conversion/i, '/recruiter/companies': /Your companies/i },
    navLabel: 'Analytics', navPath: '/recruiter/analytics',
  },
  placement: {
    email: 'placement_team.1@example.test', home: '/placement', login: '/placement/login',
    pages: { '/placement': /Students|Resume readiness/i, '/placement/students': /Student roster/i, '/placement/batches': /Create a batch/i, '/placement/drives': /Drive schedule/i, '/placement/assignments': /Assigned tests/i, '/placement/outcomes': /Placement outcomes/i },
    navLabel: 'Outcomes', navPath: '/placement/outcomes',
  },
  mentor: {
    email: 'mentor.1@example.test', home: '/mentor', login: '/mentor/login',
    pages: { '/mentor': /Roster|Active mentees/i, '/mentor/mentees': /Choose a mentee/i, '/mentor/reviews': /Awaiting review/i, '/mentor/feedback': /Feedback thread/i },
    navLabel: 'Review queue', navPath: '/mentor/reviews',
  },
  admin: {
    email: 'super_admin.1@example.test', home: '/admin', login: '/admin/login',
    pages: { '/admin': /System status/i, '/admin/users': /User directory/i, '/admin/announcements': /Publish an announcement/i, '/admin/skills': /Add a skill/i, '/admin/audit': /Audit log/i, '/admin/health': /System health/i },
    navLabel: 'User directory', navPath: '/admin/users',
  },
};

async function login(page, email, expectedPath) {
  await signIn(page, email);
  // Wait for the console URL (not for network idle: the console that loads next
  // issues a burst of data requests that may never fully settle).
  await page.waitForFunction(
    (target) => window.location.pathname.replace(/\/+$/, '') === target,
    expectedPath.replace(/\/+$/, ''),
    { timeout: 20000 },
  ).catch(() => { });
  await page.waitForTimeout(1800);
}

/**
 * Fill the sign-in form and submit it. The page is reached with
 * `domcontentloaded`, so React may not have hydrated the inputs yet: a fill
 * done too early is wiped by the first render. Retry until the value sticks.
 */
async function signIn(page, email) {
  const emailField = page.locator('input[type="email"]').first();
  await emailField.waitFor({ timeout: 20000 });
  await page.waitForFunction(
    () => document.querySelector('.auth-form, form') !== null,
    null,
    { timeout: 20000 },
  ).catch(() => { });
  for (let attempt = 0; attempt < 20; attempt += 1) {
    await emailField.fill(email);
    await page.waitForTimeout(150);
    if ((await emailField.inputValue()) === email) break;
  }
  await page.locator('input[type="password"]').first().fill(PASSWORD);
  const signedIn = page.waitForResponse(
    (response) => response.url().includes('/api/v1/auth/login') && response.request().method() === 'POST',
    { timeout: 20000 },
  ).catch(() => null);
  await page.getByRole('button', { name: /^sign in$/i }).first().click();
  await signedIn;
  return signedIn;
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true });

// ---------- 1. landing page ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('.landing-card').first().waitFor({ timeout: 20000 });
  const cards = await page.$$eval('.landing-card h3', (nodes) => nodes.map((n) => n.textContent.trim()));
  check('landing lists 5 workspaces', cards.length === 5, cards.join(', '));
  const doors = await page.$$eval('.landing-card a.ui-btn', (nodes) => nodes.map((n) => n.getAttribute('href')));
  const expected = ['/candidate/login', '/recruiter/login', '/placement/login', '/mentor/login', '/admin/login'];
  check('each card links to its own role login', expected.every((p) => doors.includes(p)) && doors.length === 5, doors.join(', '));
  const registerLinks = await page.$$eval('a[href="/register"]', (nodes) => nodes.map((n) => n.textContent.trim()));
  check('landing exposes /register for candidate sign-up', registerLinks.some((t) => /create an account|create a candidate account/i.test(t)), registerLinks.join(' | '));
  const hrefs = await page.$$eval('a', (nodes) => nodes.map((n) => n.getAttribute('href')));
  check('no /…/overview aliases on the landing page', !hrefs.some((h) => /overview/.test(h ?? '')), '');
  await page.screenshot({ path: `${OUT}/landing.png` });
  await page.close();
}

// ---------- 2. /register ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE + '/register', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(800);
  const heading = await page.textContent('.auth-card h2').catch(() => '');
  const modeSelect = await page.locator('select').count();
  check('/register opens the candidate sign-up form', /room for what/i.test(heading ?? '') && modeSelect > 0, `${page.url()} — ${heading}`);
  await page.close();
}

// ---------- 3. every role: sign-in, every URL, nav, back/forward, refresh ----------
for (const [role, cfg] of Object.entries(ROLES)) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(BASE + cfg.login, { waitUntil: 'domcontentloaded' });
  await login(page, cfg.email, cfg.home);
  check(`${role}: sign-in (plain login page) lands on ${cfg.home}`, new URL(page.url()).pathname === cfg.home, page.url());

  const visit = async (target) => {
    await page.evaluate((url) => {
      window.history.pushState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }, target);
    await page.waitForTimeout(1200);
  };

  // every screen, reached the way the browser does it in a SPA (history push):
  // a full reload on every screen would re-issue all data requests for nothing.
  for (const [path, pattern] of Object.entries(cfg.pages)) {
    await visit(path);
    const header = await page.textContent('.console-header h1').catch(() => '');
    const body = await page.textContent('.console-body').catch(() => '');
    const activeNav = await page.$$eval('.console-nav-item.is-active', (nodes) => nodes.map((n) => n.getAttribute('href')));
    check(`${role}: ${path} renders (${pattern})`, pattern.test(`${header} ${body}`.slice(0, 4000)) && page.url().endsWith(path) && activeNav.includes(path), `url=${page.url()} h1=${header} active=${activeNav.join(',')}`);
  }

  // nav click changes the URL, then back / forward, then refresh
  await page.goto(BASE + cfg.home, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1600);
  await page.locator(`.console-sidebar a[href="${cfg.navPath}"]`).first().click();
  await page.waitForTimeout(900);
  check(`${role}: sidebar NavLink updates the URL to ${cfg.navPath}`, page.url().endsWith(cfg.navPath), page.url());
  await page.goBack();
  await page.waitForTimeout(900);
  const backUrl = page.url();
  await page.goForward();
  await page.waitForTimeout(900);
  const forwardUrl = page.url();
  check(`${role}: back -> ${cfg.home}, forward -> ${cfg.navPath}`, backUrl.endsWith(cfg.home) && forwardUrl.endsWith(cfg.navPath), `back=${backUrl} forward=${forwardUrl}`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1800);
  const headingAfterReload = await page.textContent('.console-header h1').catch(() => '');
  const activeAfterReload = await page.$$eval('.console-nav-item.is-active', (nodes) => nodes.map((n) => n.getAttribute('href')));
  check(`${role}: refresh keeps ${cfg.navPath}`, page.url().endsWith(cfg.navPath) && activeAfterReload.includes(cfg.navPath), `url=${page.url()} h1=${headingAfterReload}`);

  // removed aliases are not screens: the 404 page is shown and the URL is kept
  await visit(`${cfg.home}/overview`);
  const aliasHeading = await page.textContent('.not-found-card h1').catch(() => '');
  check(`${role}: /…/overview is gone (404 page shown)`, /does not exist/i.test(aliasHeading ?? ''), `${page.url()} — ${aliasHeading}`);

  // unknown path inside the space -> error page, same URL
  await visit(`${cfg.home}/no-such-screen`);
  const notFoundHeading = await page.textContent('.not-found-card h1').catch(() => '');
  const backHome = await page.$$eval('.console-sidebar a', (nodes) => nodes.map((n) => n.getAttribute('href')));
  check(`${role}: unknown in-space path shows the 404 page`, page.url().endsWith('/no-such-screen') && /does not exist/i.test(notFoundHeading ?? ''), `url=${page.url()} — ${notFoundHeading}`);
  check(`${role}: 404 page in-space leads back (sidebar keeps ${cfg.home})`, backHome.includes(cfg.home), backHome.join(','));

  // wrong workspace: every other role's home (deep link, full reload each time)
  const others = Object.keys(ROLES).filter((r) => r !== role);
  for (const other of others) {
    const otherHome = ROLES[other].home;
    await page.goto(BASE + otherHome, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2500);
    const wrongHeading = await page.textContent('.not-found-card h1').catch(() => '');
    const homeLink = await page.getAttribute('.not-found-actions a', 'href').catch(() => '');
    check(`${role}: ${otherHome} is refused (not their space)`, /lives in the .* workspace|wrong|does not exist/i.test(wrongHeading ?? ''), `url=${page.url()} — ${wrongHeading}`);
    check(`${role}: refused ${otherHome} links back to ${cfg.home}`, homeLink === cfg.home, String(homeLink));
  }

  await page.screenshot({ path: `${OUT}/${role}-wrong-space.png` });
  await ctx.close();
}

// ---------- 4. signed-out redirects, 404, redirect guards, mobile ----------
{
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  // signed-out deep link -> that space's login with ?next= pointing at the page
  for (const [role, cfg] of Object.entries(ROLES)) {
    const deepPath = Object.keys(cfg.pages).find((p) => p !== cfg.home) ?? cfg.home;
    await page.goto(BASE + deepPath, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const expectedNext = encodeURIComponent(deepPath);
    check(`${role}: signed-out ${deepPath} -> ${cfg.login}?next=`, page.url().includes(`${cfg.login}?next=${expectedNext}`), page.url());
  }

  // ... and signing in there returns to exactly that page (candidate, deep link)
  await page.goto(BASE + '/candidate/resume', { waitUntil: 'domcontentloaded' });
  await signIn(page, ROLES.candidate.email);
  await page.waitForFunction(() => window.location.pathname === '/candidate/resume', null, { timeout: 20000 }).catch(() => { });
  check('candidate: ?next=/candidate/resume is honoured after sign-in', new URL(page.url()).pathname === '/candidate/resume', page.url());

  await page.close();
}

// ---------- 5. signed-out 404, redirect guards, mobile drawer ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  await page.goto(BASE + '/totally/unknown', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  const heading = await page.textContent('.not-found-card h1').catch(() => '');
  const primary = await page.getAttribute('.not-found-actions a', 'href').catch(() => '');
  check('signed-out unknown path shows 404 linking to /', /does not exist/i.test(heading ?? '') && primary === '/', `${heading} — ${primary} @ ${page.url()}`);

  // open redirect guard: a candidate signing in with ?next=/admin must land on /candidate
  await page.goto(BASE + '/candidate/login?next=%2Fadmin', { waitUntil: 'domcontentloaded' });
  await signIn(page, ROLES.candidate.email);
  await page.waitForFunction(() => window.location.pathname === '/candidate', null, { timeout: 20000 }).catch(() => { });
  await page.waitForTimeout(800);
  check('crafted ?next=/admin is ignored', page.url().endsWith('/candidate'), page.url());

  // signed-in candidate opening /admin/login is sent home, not shown a login form.
  // The console issues background requests that never settle, so never wait for
  // networkidle here — wait for the URL to become /candidate instead.
  await page.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.location.pathname === '/candidate', null, { timeout: 20000 }).catch(() => { });
  await page.waitForTimeout(800);
  check('signed-in candidate at /admin/login is sent to their home', page.url().endsWith('/candidate'), page.url());

  // mobile drawer still opens
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(BASE + '/candidate', { waitUntil: 'domcontentloaded' });
  await page.locator('.console-menu-toggle').waitFor({ timeout: 20000 });
  await page.waitForTimeout(600);
  await page.click('.console-menu-toggle');
  await page.waitForTimeout(400);
  const drawerX = await page.$eval('.console-sidebar', (node) => Math.round(node.getBoundingClientRect().x));
  check('mobile drawer opens', drawerX === 0, `x=${drawerX}`);
  await page.screenshot({ path: `${OUT}/mobile-drawer.png` });
  await ctx.close();
}

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
fs.writeFileSync(`${OUT}/results.txt`, results.map((r) => `${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? ' — ' + r.detail : ''}`).join('\n'));
if (failed.length) { console.log('FAILURES:\n' + failed.map((f) => `${f.name} — ${f.detail}`).join('\n')); process.exitCode = 1; }
