import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on('response', (response) => {
  const url = response.url();
  if (url.includes('/api/') && response.status() >= 400) console.log(response.status(), url.replace('http://127.0.0.1:5173', ''));
});
await page.goto('http://127.0.0.1:5173/candidate/login', { waitUntil: 'networkidle' });
await page.locator('input[type=email]').first().fill('candidate.1@example.test');
await page.locator('input[type=password]').first().fill('PlacePrep-Dev-2026!');
await page.getByRole('button', { name: /sign in/i }).first().click();
await page.waitForTimeout(3000);
console.log('--- now /candidate/jobs ---');
await page.goto('http://127.0.0.1:5173/candidate/jobs', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await browser.close();
