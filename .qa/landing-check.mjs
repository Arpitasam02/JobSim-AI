import { chromium } from '@playwright/test';

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const BASE = 'http://127.0.0.1:5173';
const OUT = '.qa/new-landing';

const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.locator('.landing-service').first().waitFor({ timeout: 20000 });

const report = {};
report.h1 = await page.textContent('.landing-hero h1');
report.services = await page.locator('.landing-service').count();
report.steps = await page.locator('.landing-steps-list li').count();
report.serviceTitles = await page.$$eval('.landing-service h3', (n) => n.map((x) => x.textContent.trim()));
// no internal URLs anywhere on the page
report.bodyHasPath = /\/candidate\/login|\/placement\/login|WORKSPACE|Sign in\s+/i.test(await page.innerText('body'));
report.hrefs = await page.$$eval('a', (n) => n.map((x) => x.getAttribute('href')));
await page.screenshot({ path: `${OUT}/landing.png`, fullPage: true });

// Get started dialog
await page.getByRole('button', { name: /Get started/i }).first().click();
await page.locator('.role-dialog[open]').waitFor({ timeout: 5000 });
report.dialogOpen = await page.locator('.role-dialog[open]').count();
report.choices = await page.$$eval('.role-choice strong', (n) => n.map((x) => x.textContent.trim()));
report.dialogShowsPaths = /\/(candidate|recruiter|placement|mentor|admin)\/login|\/workspace/i.test(await page.innerText('.role-dialog'));
await page.screenshot({ path: `${OUT}/dialog.png` });

// choosing Placement team navigates to its login
await page.locator('.role-choice', { hasText: 'Placement team' }).click();
await page.waitForTimeout(800);
report.afterPlacement = new URL(page.url()).pathname;

// Esc closes
await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
await page.getByRole('button', { name: /Get started/i }).first().click();
await page.locator('.role-dialog[open]').waitFor();
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
report.dialogClosedOnEsc = (await page.locator('.role-dialog[open]').count()) === 0;

report.consoleErrors = errors;
console.log(JSON.stringify(report, null, 2));
await browser.close();
