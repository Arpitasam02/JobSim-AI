import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const page = await browser.newPage();
const logs = [];
page.on('console', (m) => logs.push(`${m.type()}: ${m.text().slice(0, 300)}`));
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message.slice(0, 500)}`));
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
const html = await page.evaluate(() => ({
  rootChildren: document.getElementById('root')?.children.length,
  bodyText: document.body.innerText.slice(0, 120),
  styleTags: document.querySelectorAll('style').length,
  linkTags: [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => l.href),
}));
console.log(JSON.stringify(html, null, 1));
console.log('--- console ---');
logs.slice(0, 12).forEach((l) => console.log(l));
await browser.close();
