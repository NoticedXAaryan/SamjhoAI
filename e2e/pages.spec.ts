import { expect, test } from '@playwright/test';
import { expectAccessible, newPerson, signUp } from './helpers';

test('public pages are accessible', async ({ browser }) => {
  const page = await newPerson(browser);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const path of ['/', '/sign-in', '/sign-up', '/meeting/no-such-meeting']) {
    await page.goto(path);
    await expectAccessible(page);
  }
});

test('signing in returns to the page that asked for it', async ({ browser }) => {
  const page = await newPerson(browser);
  await page.goto('/meeting/kd7m-x3qp-t9wz/transcript');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByRole('link', { name: 'Create an account' }).click();
  await expect(page).toHaveURL(/sign-up\?callbackURL=%2Fmeeting%2Fkd7m-x3qp-t9wz%2Ftranscript/);
});

test('a meeting can be scheduled, shared and cancelled', async ({ browser }) => {
  const page = await newPerson(browser);
  await signUp(page, 'Hari');
  await page.getByLabel('Title').fill('Quarterly review');
  await page.getByRole('switch', { name: 'Schedule for later' }).click();
  await page.getByLabel('Starts').fill(`${new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10)}T15:30`);
  await page.getByRole('button', { name: 'Schedule meeting' }).click();

  const row = page.getByRole('listitem').filter({ hasText: 'Quarterly review' });
  await expect(row).toContainText('3:30');
  await expectAccessible(page);
  await row.getByRole('button', { name: 'Copy link' }).click();
  await expect(row.getByText('Link copied')).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  await row.getByRole('button', { name: 'Cancel Quarterly review' }).click();
  await page.getByRole('button', { name: 'Cancel meeting' }).click();
  await expect(page.getByText('No open meetings.')).toBeVisible();
  await page.goto(link);
  await expect(page.getByRole('heading', { name: 'This meeting has ended' })).toBeVisible();
});
