import { chromium } from '@playwright/test';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

/** Any visible text or href that mentions admin. */
async function adminLeaks(page) {
  const text = await page.innerText('body');
  const hrefs = await page.$$eval('a', (n) => n.map((x) => x.getAttribute('href')));
  const textHit = /\badmin\b|administrator/i.test(text);
  const hrefHit = hrefs.some((h) => /admin/i.test(h ?? ''));
  return { textHit, hrefHit, hrefs, text: text.slice(0, 200) };
}

const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

// 1. Landing page: no admin text, no admin link
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.locator('.landing-service').first().waitFor({ timeout: 20000 });
let leak = await adminLeaks(page);
check('landing has no admin text', !leak.textHit);
check('landing has no admin href', !leak.hrefHit, leak.hrefs.join(','));

// 2. Get started dialog: four choices, no admin
await page.getByRole('button', { name: /Get started/i }).first().click();
await page.locator('.role-dialog[open]').waitFor();
const choices = await page.$$eval('.role-choice strong', (n) => n.map((x) => x.textContent.trim()));
check('dialog lists 4 public account types', choices.length === 4, choices.join(', '));
check('dialog has no admin choice', !choices.some((c) => /admin/i.test(c)));
leak = await page.evaluate(() => ({ text: document.querySelector('.role-dialog').innerText }));
check('dialog text mentions no admin', !/\badmin|administrator/i.test(leak.text));
await page.keyboard.press('Escape');

// 3. Signed-out 404 must not name admin or confirm /admin exists
await page.goto(BASE + '/totally/unknown', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(400);
leak = await adminLeaks(page);
check('signed-out 404 mentions no admin', !leak.textHit && !leak.hrefHit);

await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
const adminHomeUrl = new URL(page.url()).pathname;
// Typing the admin home is allowed to lead to the admin sign-in (that is the
// admin's own manual entry); what matters is that no *public* page advertises it.
check('typing /admin reaches the admin sign-in only', adminHomeUrl === '/admin/login' || adminHomeUrl === '/admin', adminHomeUrl);

// 4. Signed-in candidate opening /admin must not be told an admin space exists
await page.goto(BASE + '/candidate/login', { waitUntil: 'domcontentloaded' });
await page.locator('input[type="email"]').first().waitFor({ timeout: 20000 });
for (let i = 0; i < 20; i += 1) {
  await page.locator('input[type="email"]').first().fill('candidate.1@example.test');
  await page.waitForTimeout(120);
  if ((await page.locator('input[type="email"]').first().inputValue()) === 'candidate.1@example.test') break;
}
await page.locator('input[type="password"]').first().fill('PlacePrep-Dev-2026!');
await page.getByRole('button', { name: /^sign in$/i }).first().click();
await page.waitForFunction(() => window.location.pathname === '/candidate', null, { timeout: 20000 }).catch(() => { });
await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1200);
const wrongText = await page.innerText('.not-found-card').catch(() => '');
check('signed-in candidate at /admin sees a generic 404, admin never named', /does not exist/i.test(wrongText) && !/admin/i.test(wrongText), wrongText.split('\n').slice(0, 2).join(' / '));

// 5. Typing /admin/login still works: it shows the admin sign-in form.
// Fresh, signed-out context — a signed-in user is (correctly) redirected home.
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const anon = await ctx.newPage();
  await anon.goto(BASE + '/admin/login', { waitUntil: 'domcontentloaded' });
  await anon.waitForTimeout(1000);
  const hasEmail = await anon.locator('input[type="email"]').count();
  check('/admin/login opens the real admin sign-in when typed (signed out)', hasEmail > 0 && new URL(anon.url()).pathname === '/admin/login', `email fields=${hasEmail} url=${new URL(anon.url()).pathname}`);
  check('admin sign-in page does not link to other workspaces', !(await anon.$$eval('a', (n) => n.map((x) => x.getAttribute('href')))).some((h) => /\/login$/.test(h ?? '') && !/admin/.test(h ?? '')));
  await anon.screenshot({ path: '.qa/new-landing/admin-login-typed.png' });
  await ctx.close();
}

// screenshot
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.locator('.landing-service').first().waitFor();
await page.screenshot({ path: '.qa/new-landing/landing-no-admin.png', fullPage: true });

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
await browser.close();
if (failed.length) process.exitCode = 1;
