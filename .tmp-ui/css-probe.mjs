import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
const info = await page.evaluate(() => {
  const grid = document.querySelector('.landing-grid');
  const nav = document.querySelector('.landing-nav');
  const hero = document.querySelector('.landing-hero');
  const pick = (element) => element ? {
    display: getComputedStyle(element).display,
    gridTemplate: getComputedStyle(element).gridTemplateColumns,
    maxWidth: getComputedStyle(element).maxWidth,
    justifyContent: getComputedStyle(element).justifyContent,
    padding: getComputedStyle(element).padding,
  } : null;
  return { grid: pick(grid), nav: pick(nav), hero: pick(hero), sheets: [...document.styleSheets].map((s) => s.href?.split('/').pop() ?? 'inline') };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
