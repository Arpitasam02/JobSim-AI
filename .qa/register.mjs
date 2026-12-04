export default async function run(page, ui) {
  await page.waitForTimeout(800);
  // Open the register form.
  await page.getByRole('button', { name: 'Create account' }).click();
  await page.waitForTimeout(600);

  const registerState = await page.evaluate(() => ({
    roles: [...document.querySelectorAll('.auth-role-option')].map((el) => el.innerText.replace(/\n/g, ' | ')),
    hasInviteCode: Boolean([...document.querySelectorAll('label')].find((el) => /invite code/i.test(el.innerText))),
    inputs: [...document.querySelectorAll('input')].map((el) => el.getAttribute('autocomplete') || el.type),
  }));

  // Pick the Platform admin role, which must reveal the invite-code field.
  await page.getByRole('radio', { name: /Platform admin/i }).click();
  await page.waitForTimeout(400);
  const adminState = await page.evaluate(() => ({
    selected: document.querySelector('.auth-role-option.is-selected')?.innerText.replace(/\n/g, ' | '),
    inviteVisible: [...document.querySelectorAll('label')].some((el) => /invite code/i.test(el.innerText)),
  }));

  return { registerState, adminState };
}
