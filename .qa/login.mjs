export default async function run(page, ui) {
  await page.waitForTimeout(1200);
  const text = await ui.snapshot({ full: true });
  const result = await page.evaluate(() => ({
    title: document.title,
    bodyChars: document.body.innerText.length,
    fontScale: getComputedStyle(document.documentElement).fontSize,
    bodyFont: getComputedStyle(document.body).fontSize,
    bg: getComputedStyle(document.body).backgroundImage.slice(0, 60),
    roles: [...document.querySelectorAll('.auth-role-option')].map((el) => el.innerText.replace(/\n/g, ' | ')),
    headings: [...document.querySelectorAll('h1,h2')].map((el) => el.innerText),
    hasPasswordToggle: Boolean(document.querySelector('.password-toggle')),
    hasSavedChip: Boolean(document.querySelector('.auth-saved-chip')),
  }));
  return { ...result, treeHead: text.slice(0, 1600) };
}
