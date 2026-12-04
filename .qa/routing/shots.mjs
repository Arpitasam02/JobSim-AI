import { chromium } from '@playwright/test';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:5173';
const browser = await chromium.launch({ executablePath: CHROME, headless: true });

async function shoot(email, loginPath, target, file, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport });
  const page = await ctx.newPage();
  await page.goto(BASE + loginPath, { waitUntil: 'networkidle' });
  await page.locator('input[type="email"]').first().fill(email);
  await page.locator('input[type="password"]').first().fill('PlacePrep-Dev-2026!');
  await page.getByRole('button', { name: /^sign in$/i }).first().click();
  await page.waitForTimeout(3500);
  await page.evaluate((url) => { window.history.pushState({}, '', url); window.dispatchEvent(new PopStateEvent('popstate')); }, target);
  await page.waitForTimeout(2000);
  await page.screenshot({ path: file });
  console.log(file, page.url());
  await ctx.close();
}

await shoot('super_admin.1@example.test', '/admin/login', '/admin/users', '.qa/routing/admin-users.png');
await shoot('placement_team.1@example.test', '/placement/login', '/placement/outcomes', '.qa/routing/placement-outcomes.png');
await shoot('candidate.1@example.test', '/candidate/login', '/candidate', '.qa/routing/mobile-drawer.png', { width: 390, height: 844 });
await browser.close();
