import { chromium } from '@playwright/test';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

// ---------- 1. landing page ----------
let page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(BASE + '/', { waitUntil: 'networkidle' });
const cards = await page.$$eval('.landing-card h3', (nodes) => nodes.map((n) => n.textContent.trim()));
check('landing lists 5 workspaces', cards.length === 5, cards.join(', '));
const doors = await page.$$eval('.landing-card a.ui-btn', (nodes) => nodes.map((n) => n.getAttribute('href')));
check('each card links to its own login', ['/candidate/login', '/recruiter/login', '/placement/login', '/mentor/login', '/admin/login'].every((path) => doors.includes(path)), doors.join(', '));
await page.screenshot({ path: '.tmp-ui/landing.png' });

// ---------- 2. deep link while signed out ----------
await page.goto(BASE + '/candidate/jobs', { waitUntil: 'networkidle' });
check('signed-out deep link -> role login with ?next', page.url().includes('/candidate/login') && page.url().includes('next=%2Fcandidate%2Fjobs'), page.url());

// ---------- 3. login as candidate ----------
await page.goto(BASE + '/candidate/login', { waitUntil: 'networkidle' });
await page.locator('input[type="email"]').first().fill('candidate.1@example.test');
await page.locator('input[type="password"]').first().fill('PlacePrep-Dev-2026!');
await page.getByRole('button', { name: /sign in/i }).first().click();
await page.waitForURL('**/candidate', { timeout: 15000 }).catch(() => { });
check('login lands on /candidate', page.url().endsWith('/candidate'), page.url());

// ---------- 4. nav changes the URL ----------
await page.locator('.console-sidebar a', { hasText: 'Explore jobs' }).first().click();
await page.waitForTimeout(1200);
check('clicking nav updates the URL', page.url().endsWith('/candidate/jobs'), page.url());

// ---------- 5. back / forward ----------
await page.goBack();
await page.waitForTimeout(900);
const backUrl = page.url();
await page.goForward();
await page.waitForTimeout(900);
check('browser back returns to /candidate', backUrl.endsWith('/candidate'), backUrl);
check('browser forward returns to /candidate/jobs', page.url().endsWith('/candidate/jobs'), page.url());

// ---------- 6. refresh keeps the screen ----------
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const heading = await page.textContent('.console-header h1').catch(() => '');
check('refresh keeps the same screen', page.url().endsWith('/candidate/jobs') && /Explore jobs/i.test(heading ?? ''), `${page.url()} heading=${heading}`);

// ---------- 7. 404 inside the app ----------
await page.goto(BASE + '/candidate/does-not-exist', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
check('unknown candidate path falls back to the space home', page.url().endsWith('/candidate'), page.url());

// ---------- 8. wrong workspace ----------
await page.goto(BASE + '/admin/users', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const wrongText = await page.textContent('.not-found-card h1').catch(() => '');
check('candidate opening /admin sees the error page', /admin workspace/i.test(wrongText ?? ''), wrongText ?? page.url());
const backLink = await page.getAttribute('.not-found-actions a', 'href').catch(() => '');
check('error page links back to the candidate home', backLink === '/candidate', String(backLink));
await page.screenshot({ path: '.tmp-ui/wrong-space.png' });

// ---------- 9. unknown top-level path ----------
await page.goto(BASE + '/totally/unknown', { waitUntil: 'networkidle' });
await page.waitForTimeout(600);
const unknownHeading = await page.textContent('.not-found-card h1').catch(() => '');
check('unknown path shows the 404 page', /does not exist/i.test(unknownHeading ?? ''), unknownHeading ?? '');
await page.screenshot({ path: '.tmp-ui/not-found.png' });

// ---------- 10. mobile drawer still works ----------
await page.setViewportSize({ width: 390, height: 844 });
await page.goto(BASE + '/candidate', { waitUntil: 'networkidle' });
await page.waitForTimeout(800);
await page.click('.console-menu-toggle');
await page.waitForTimeout(400);
const drawerX = await page.$eval('.console-sidebar', (node) => Math.round(node.getBoundingClientRect().x));
check('mobile drawer opens', drawerX === 0, `x=${drawerX}`);

await page.close();
await browser.close();

const failed = results.filter((result) => !result.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) { console.log('FAILURES:', failed.map((f) => f.name).join(' | ')); process.exitCode = 1; }
