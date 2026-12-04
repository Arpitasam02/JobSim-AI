import { chromium } from '@playwright/test';
const browser = await chromium.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto('http://127.0.0.1:5173/', { waitUntil: 'networkidle' });
const info = await page.evaluate(() => {
  const style = document.querySelector('style');
  const text = style?.textContent ?? '';
  const rules = style?.sheet?.cssRules?.length ?? -1;
  const hasLanding = /\.landing-grid/.test(text);
  const hasConsoleShell = /\.console-shell/.test(text);
  const gridEl = document.querySelector('.landing-grid');
  const matches = gridEl ? [...document.styleSheets].flatMap((sheet) => {
    try { return [...sheet.cssRules].filter((rule) => rule.selectorText?.includes('landing-grid')).map((rule) => rule.cssText); } catch { return []; }
  }) : [];
  return { styleLength: text.length, rules, hasLanding, hasConsoleShell, matches, headChildren: [...document.head.children].map((c) => c.tagName + (c.rel ? ':' + c.rel : '')) };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
