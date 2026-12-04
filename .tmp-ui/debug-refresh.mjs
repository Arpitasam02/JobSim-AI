import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const page = await browser.newPage();
page.on('response', async (response) => {
  if (response.url().includes('/auth/')) console.log('RESP', response.status(), response.url().replace('http://127.0.0.1:5173', ''));
});
await page.goto('http://127.0.0.1:5173/candidate/login', { waitUntil: 'networkidle' });
await page.locator('input[type="email"]').first().fill('candidate.1@example.test');
await page.locator('input[type="password"]').first().fill('PlacePrep-Dev-2026!');
await page.getByRole('button', { name: /sign in/i }).first().click();
await page.waitForTimeout(3000);
console.log('cookies after login:', (await page.context().cookies()).map((c) => `${c.name} path=${c.path} sameSite=${c.sameSite}`).join(' | '));
console.log('localStorage hint:', await page.evaluate(() => localStorage.getItem('placeprep_has_session')));
console.log('--- reloading ---');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
console.log('url after reload:', page.url());
await browser.close();
