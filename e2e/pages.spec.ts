import { expect, test } from '@playwright/test';
import { expectAccessible, newPerson, PASSWORD, signUp, startMeeting } from './helpers';

test('public pages are accessible', async ({ browser }) => {
  const page = await newPerson(browser);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ reducedMotion: 'reduce', colorScheme });
    for (const path of ['/', '/sign-in', '/sign-up', '/forgot-password', '/reset-password', '/meeting/no-such-meeting']) {
      await page.goto(path);
      // The browser builds the last of these, so it is not there yet when the page has loaded.
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
    }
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

test('the chosen theme is there from the first paint', async ({ browser }) => {
  const page = await newPerson(browser);
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const light = await background();
  await page.getByRole('switch', { name: 'Dark mode' }).click();
  const dark = await background();
  expect(dark).not.toBe(light);

  const html = await (await page.request.get('/')).text();
  expect(html).toContain('data-theme="dark"');
  await page.goto('/sign-in');
  expect(await background()).toBe(dark);
});

test('pages run only our own scripts', async ({ browser }) => {
  const page = await newPerson(browser);
  const blocked: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('Content Security Policy')) blocked.push(message.text());
  });
  const response = await page.goto('/');
  expect(response!.headers()['content-security-policy']).toContain("'strict-dynamic'");
  await page.waitForLoadState('networkidle');
  expect(blocked).toEqual([]);
  await page.evaluate(() => {
    const element = document.createElement('div');
    element.innerHTML = '<img src="/missing" onerror="window.injected = true">';
    document.body.append(element);
  });
  await expect.poll(() => blocked.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => 'injected' in window)).toBe(false);
});

test('a forgotten password can be replaced by email', async ({ browser }) => {
  const page = await newPerson(browser);
  const email = await signUp(page, 'Mina');
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.goto('/sign-in');
  await page.getByRole('link', { name: 'Forgot your password?' }).click();
  await expect(page.getByRole('heading', { name: 'Forgot your password?' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send link' }).click();
  await expect(page.getByText('a link is on its way')).toBeVisible();

  const inbox = `http://localhost:8025/view/latest.txt?query=${encodeURIComponent(`to:${email}`)}`;
  let link = '';
  await expect.poll(async () => {
    const response = await page.request.get(inbox);
    link = response.ok() ? (await response.text()).match(/http:\/\/localhost:3000\S+/)?.[0] ?? '' : '';
    return link;
  }).not.toBe('');

  await page.goto(link);
  await page.getByLabel('New password').fill('an-entirely-new-password');
  await page.getByRole('button', { name: 'Save password' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('an-entirely-new-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Your meetings' })).toBeVisible();

  await page.goto(link);
  await expect(page.getByText('This link has expired or was already used.')).toBeVisible();
});

test('people can change and delete what is theirs', async ({ browser }) => {
  const page = await newPerson(browser);
  const path = await startMeeting(page, { title: 'Old news', waitingRoom: false });
  await page.getByRole('button', { name: 'End for all' }).click();
  await page.getByRole('button', { name: 'End meeting' }).click();
  await page.waitForURL('**/transcript');

  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'Delete Old news' }).click();
  await page.getByRole('button', { name: 'Delete meeting' }).click();
  await expect(page.getByRole('paragraph').filter({ hasText: 'Old news' })).toBeHidden();
  expect((await page.goto(`${path}/transcript`))!.status()).toBe(404);

  await page.goto('/account');
  await expectAccessible(page);
  await page.getByLabel('Name', { exact: true }).fill('Hari Menon');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Account: Hari Menon' })).toBeVisible();
  await page.getByLabel('Name', { exact: true }).fill('<b>Hari</b>');
  await page.getByRole('button', { name: 'Save name' }).click();
  await expect(page.getByText('Display name contains unsupported characters.')).toBeVisible();

  await page.getByLabel('Password, to confirm').fill('not-the-password');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await expect(page.getByRole('alert').filter({ hasText: /password/i })).toBeVisible();
  await page.getByLabel('Password, to confirm').fill(PASSWORD);
  await page.getByRole('button', { name: 'Delete my account' }).click();
  await page.waitForURL('/');
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
});
