import { expect, test, type Page } from '@playwright/test';
import { expectAccessible, giveCamera, keepToken, reuseToken, joinAsGuest, newPerson, signUp, startMeeting } from './helpers';

test('a guest is let in, reads the host, and the host keeps the transcript', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'Launch plan', waitingRoom: true });

  await test.step('the guest waits until the host admits them', async () => {
    await joinAsGuest(guest, path, 'Asha');
    await expect(guest.getByRole('heading', { name: 'Waiting for the host' })).toBeVisible();
    await expect(host.getByText('Asha wants to join.')).toBeVisible();
    await host.getByRole('button', { name: 'Admit Asha' }).click();
    await expect(guest.getByRole('button', { name: 'People (2)' })).toBeVisible();
  });

  await test.step('video from the host reaches the guest', async () => {
    await expect.poll(() => guest.evaluate(() =>
      [...document.querySelectorAll<HTMLVideoElement>('.lk-participant-tile video')]
        .filter((video) => video.videoWidth > 0 && video.currentTime > 0).length)).toBe(2);
  });

  await test.step('the room fills the window', async () => {
    const leave = await guest.getByRole('button', { name: 'Leave' }).boundingBox();
    const height = guest.viewportSize()!.height;
    expect(leave!.y + leave!.height).toBeGreaterThan(height - 40);
    expect(leave!.y + leave!.height).toBeLessThanOrEqual(height);
  });

  await test.step('nobody is listened to until somebody needs captions', async () => {
    expect(await host.evaluate(() => window.fakeSpeech.listening)).toBe(false);
    await guest.getByRole('button', { name: 'Captions' }).click();
    await expect(host.getByText('Your speech is being captioned for Asha.')).toBeVisible();
    expect(await host.evaluate(() => window.fakeSpeech.listening)).toBe(true);
  });

  const captions = guest.getByRole('region', { name: 'Live captions' });
  await test.step('captions appear while the host is still speaking', async () => {
    await host.evaluate(() => window.fakeSpeech.say('We open on', false));
    await expect(captions).toContainText('Hari: We open on');
    await host.evaluate(() => window.fakeSpeech.say('We open on Thursday.', true));
    await expect(captions).toContainText('Hari: We open on Thursday.');
    await expect(captions.locator('p')).toHaveCount(1);
  });

  await test.step('muting stops speech recognition', async () => {
    await host.getByRole('button', { name: 'Mute', exact: true }).click();
    await expect(host.getByText('Your speech is being captioned')).toBeHidden();
    expect(await host.evaluate(() => window.fakeSpeech.listening)).toBe(false);
  });

  await test.step('every panel is accessible', async () => {
    for (const colorScheme of ['dark', 'light'] as const) {
      await guest.emulateMedia({ colorScheme });
      for (const name of ['Transcript', 'Chat', 'People (2)', 'Signs', 'Settings']) {
        await guest.getByRole('button', { name, exact: true }).click();
        await expectAccessible(guest);
      }
      await guest.getByRole('switch', { name: 'High contrast' }).click();
      await expectAccessible(guest);
      await guest.getByRole('switch', { name: 'High contrast' }).click();
    }
  });

  await test.step('ending saves what was said last', async () => {
    // Unmuted again, so both speakers are on screen together.
    await host.getByRole('button', { name: 'Unmute' }).click();
    await expect(host.getByText('Your speech is being captioned for Asha.')).toBeVisible();
    await host.evaluate(() => window.fakeSpeech.say('Any questions?', true));
    await guest.evaluate(() => window.fakeSpeech.say('See you there.', true));
    await expect(captions).toContainText('Asha: See you there.');
    const colorOf = (name: string) => captions.getByText(`${name}:`).first().evaluate((element) => getComputedStyle(element).color);
    expect(await colorOf('Asha')).not.toBe(await colorOf('Hari'));
    await host.getByRole('button', { name: 'End for all' }).click();
    await host.getByRole('button', { name: 'End meeting' }).click();
    await expect(guest.getByText('The host ended this meeting.')).toBeVisible();
    await host.waitForURL('**/transcript');
    await expect(host.getByRole('listitem')).toContainText(['We open on Thursday.', 'See you there.']);
    await expectAccessible(host);
  });

  await test.step('only the host can read the transcript', async () => {
    const stranger = await newPerson(browser);
    await signUp(stranger, 'Sam');
    await stranger.goto(`${path}/transcript`);
    await expect(stranger.getByText('There is nothing at this address')).toBeVisible();
  });
});

test('the host can mute, remove and lock people out', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'Open door', waitingRoom: false });
  const token = keepToken(guest);
  await joinAsGuest(guest, path, 'Ravi');
  await expect(guest.getByRole('button', { name: 'Mute', exact: true })).toBeVisible();
  await host.getByRole('button', { name: 'People (2)' }).click();

  await host.getByRole('button', { name: 'Mute Ravi' }).click();
  await expect(guest.getByRole('button', { name: 'Unmute' })).toBeVisible();

  await host.getByRole('switch', { name: 'Lock meeting' }).click();
  const latecomer = await newPerson(browser);
  await joinAsGuest(latecomer, path, 'Lena');
  await expect(latecomer.getByText('The host has locked this meeting.')).toBeVisible();

  await test.step('an admitted guest can still reconnect to a locked meeting', async () => {
    await guest.reload();
    await joinAsGuest(guest, path, 'Ravi');
    await expect(host.getByRole('button', { name: 'People (2)' })).toBeVisible();
  });

  await host.getByRole('switch', { name: 'Lock meeting' }).click();
  await host.getByRole('button', { name: 'Remove Ravi' }).click();
  await host.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(guest.getByText('The host removed you from this meeting.')).toBeVisible();
  await joinAsGuest(guest, path, 'Ravi again');
  await expect(guest.getByText('The host removed you from this meeting.')).toBeVisible();

  await test.step('a token from before does not help, even while the host is away', async () => {
    await host.close();
    await reuseToken(guest, await token);
    await joinAsGuest(guest, path, 'Ravi');
    await expect(guest.getByText('The host removed you from this meeting.')).toBeVisible();
  });
});

test('an ended meeting cannot be carried on without the host', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'Short meeting', waitingRoom: false });
  const token = keepToken(guest);
  await joinAsGuest(guest, path, 'Ravi');
  await expect(guest.getByRole('button', { name: 'People (2)' })).toBeVisible();
  await guest.goto('about:blank');
  await reuseToken(guest, await token);
  await joinAsGuest(guest, path, 'Ravi');
  await expect(guest.getByRole('button', { name: 'People (2)' })).toBeVisible();

  await guest.goto(path);
  await guest.getByLabel('Your name').fill('Ravi');
  await host.getByRole('button', { name: 'End for all' }).click();
  await host.getByRole('button', { name: 'End meeting' }).click();
  await host.waitForURL('**/transcript');
  await guest.getByRole('button', { name: 'Join meeting' }).click();
  await expect(guest.getByRole('heading', { name: 'You are not in the meeting' })).toBeVisible();
});

test('the API refuses people who have not been let in', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'Closed door', waitingRoom: true });
  const api = `/api/meetings/${path.split('/').pop()}`;
  const post = (url: string, body: unknown) => guest.evaluate(
    async ([target, json]) => (await fetch(target, { method: 'POST', body: json })).status,
    [url, JSON.stringify(body)] as const,
  );
  const lines = [{
    id: crypto.randomUUID(), userId: 'x', userName: 'Hari', type: 'speech', content: 'Forged',
    language: 'en-US', confidence: 1, timestamp: Date.now(),
  }];

  await guest.goto(path);
  expect(await post(`${api}/transcript`, { lines })).toBe(401);
  const fromElsewhere = await guest.request.post('/api/livekit/token', { headers: { origin: 'https://evil.example' }, data: {} });
  expect(fromElsewhere.status()).toBe(403);
  const forgedEvent = await guest.request.post('/api/livekit/webhook', { data: { event: 'participant_joined' } });
  expect(forgedEvent.status()).toBe(401);
  await joinAsGuest(guest, path, 'Mallory');
  await expect(guest.getByRole('heading', { name: 'Waiting for the host' })).toBeVisible();
  expect(await post(`${api}/transcript`, { lines })).toBe(403);
  expect(await post(`${api}/host`, { action: 'settings', waitingRoom: false })).toBe(401);

  await signUp(guest, 'Mallory');
  expect(await post(`${api}/host`, { action: 'settings', waitingRoom: false })).toBe(403);
});

test('nobody can take the place of a line somebody else is about to save', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'On the record', waitingRoom: false });
  await joinAsGuest(guest, path, 'Mallory');
  await expect(guest.getByRole('button', { name: 'People (2)' })).toBeVisible();
  const save = (page: Page, id: string, content: string, timestamp = Date.now()) => page.evaluate(
    async ([url, body]) => (await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })).status,
    [`/api/meetings/${path.split('/').pop()}/transcript`, JSON.stringify({
      lines: [{ id, userId: 'x', userName: 'x', type: 'speech', content, language: 'en-US', confidence: 1, timestamp }],
    })] as const,
  );
  const id = crypto.randomUUID();
  expect(await save(guest, id, 'Nothing to see')).toBe(200);
  expect(await save(host, id, 'The budget is approved')).toBe(200);
  expect(await save(host, id, 'The budget is approved')).toBe(200);
  expect(await save(guest, crypto.randomUUID(), 'Later', 1e300)).toBe(400);
  await host.goto(`${path}/transcript`);
  await expect(host.getByText('The budget is approved')).toHaveCount(1);
});

test('a hand held to the camera is seen by everyone, without captions', async ({ browser }) => {
  const signer = await newPerson(browser);
  await giveCamera(signer, 'thumb');
  const reader = await newPerson(browser);
  const path = await startMeeting(signer, { title: 'Signs', waitingRoom: false });
  await joinAsGuest(reader, path, 'Asha');
  await expect(reader.getByRole('button', { name: 'People (2)' })).toBeVisible();

  await signer.getByRole('button', { name: 'Signs' }).click();
  await expectAccessible(signer);
  await signer.getByLabel('Thumb up says').fill('I agree');
  await signer.getByRole('switch', { name: 'Recognise my hand signs' }).click();
  await expect(signer.getByText('Sent: 👍 I agree')).toBeVisible({ timeout: 40_000 });
  const popup = reader.getByRole('status', { name: 'Hand signs' });
  await expect(popup).toContainText('Hari: I agree');

  await test.step('the sign does not cover anyone’s video', async () => {
    const [video, sign] = await Promise.all([reader.getByRole('main').boundingBox(), popup.boundingBox()]);
    expect(sign!.y).toBeGreaterThanOrEqual(video!.y + video!.height);
  });

  await test.step('a hand that stays up is not sent again', async () => {
    await expect(popup).not.toContainText('I agree', { timeout: 20_000 });
    await reader.getByRole('button', { name: 'Transcript' }).click();
    await expect(reader.getByText('I agree')).toHaveCount(1);
  });
});

test('letters of the ASL alphabet become words', async ({ browser }) => {
  const signer = await newPerson(browser);
  await giveCamera(signer, 'fist');
  const reader = await newPerson(browser);
  const path = await startMeeting(signer, { title: 'Spelling', waitingRoom: false });
  await joinAsGuest(reader, path, 'Asha');
  await expect(reader.getByRole('button', { name: 'People (2)' })).toBeVisible();

  await signer.getByRole('button', { name: 'Signs' }).click();
  await signer.getByRole('radio', { name: 'ASL letters' }).click();
  await expect(signer.getByText('Spelling: S')).toBeVisible({ timeout: 40_000 });
  await expectAccessible(signer);
  await expect(reader.getByRole('status', { name: 'Hand signs' })).toContainText('Hari: S');

  await test.step('a letter can be taken back, and made again', async () => {
    await signer.getByRole('button', { name: 'Undo letter' }).click();
    await expect(signer.getByText('Spelling: S')).toBeHidden();
    await signer.evaluate(() => window.fakeHand.show(false));
    await signer.waitForTimeout(500);
    await signer.evaluate(() => window.fakeHand.show(true));
    await expect(signer.getByText('Spelling: S')).toBeVisible();
  });

  await signer.evaluate(() => window.fakeHand.show(false));
  await expect(signer.getByText('Sent: S')).toBeVisible();
  await reader.getByRole('button', { name: 'Transcript' }).click();
  await expect(reader.getByRole('log')).toContainText('S');
});

test('ASL words can be chosen, and say what they are', async ({ browser }) => {
  const signer = await newPerson(browser);
  await giveCamera(signer, 'fist');
  await startMeeting(signer, { title: 'Words', waitingRoom: false });
  await signer.getByRole('button', { name: 'Signs' }).click();
  await signer.getByRole('radio', { name: 'ASL words' }).click();
  await expect(signer.getByText('Sign a word, then lower your hands.')).toBeVisible({ timeout: 40_000 });
  await signer.getByText('Words it knows').click();
  await expect(signer.getByText('grandma, grandpa')).toBeVisible();
  await expectAccessible(signer);

  await signer.getByLabel('Read my hands as', { exact: true }).selectOption('My signs');
  await expect(signer.getByText('Sent: ✊ Please wait')).toBeVisible();
  await expect(signer.getByRole('radio', { name: 'My signs' })).toBeChecked();
});

test('somebody teaches Samjho a moving sign, and keeps it', async ({ browser }) => {
  // Four recordings' worth of waiting, on machines without a graphics chip.
  test.slow();
  const signer = await newPerson(browser);
  await giveCamera(signer, 'fist');
  await startMeeting(signer, { title: 'Lesson', waitingRoom: false });
  await signer.getByRole('button', { name: 'Signs' }).click();
  await signer.getByRole('switch', { name: 'Recognise my hand signs' }).click();
  await signer.getByLabel('What does the sign say?').fill('Good morning', { timeout: 40_000 });
  await expectAccessible(signer);

  await signer.getByRole('button', { name: 'Teach this sign' }).click();
  await signer.getByRole('button', { name: 'Stop teaching' }).click();
  await signer.getByRole('button', { name: 'Teach this sign' }).click();
  await expect(signer.getByText('Example 1 of 3', { exact: true })).toBeInViewport();
  const learned = signer.getByText('Learned “Good morning”.');
  const lesson = signer.getByRole('status', { name: 'Lesson' });
  // Three examples, and any that a busy machine could not follow are asked for again.
  for (let take = 1; take <= 6; take++) {
    await expect(lesson.filter({ hasText: 'Get ready' }).or(learned)).toBeAttached();
    if (await learned.isVisible()) break;
    await signer.evaluate(() => window.fakeHand.reset());
    await expect(lesson).toHaveText('Sign now');
    await signer.evaluate((ms) => window.fakeHand.sweep(ms), 1_100 + take * 100);
  }
  await expect(learned).toBeVisible();

  const sent = signer.getByText('Sent: Good morning');
  const signAgain = async () => {
    await signer.evaluate(async () => {
      window.fakeHand.show(false);
      window.fakeHand.reset();
      await new Promise((resolve) => setTimeout(resolve, 600));
      window.fakeHand.show(true);
      await new Promise((resolve) => setTimeout(resolve, 400));
      await window.fakeHand.sweep(1_000);
    });
    await expect(sent).toBeVisible({ timeout: 2_000 });
  };
  await signAgain();

  await test.step('it is still known after a reload, and can be forgotten', async () => {
    await signer.reload();
    await signer.getByRole('button', { name: 'Join meeting' }).click();
    await signer.getByRole('button', { name: 'Signs' }).click();
    await expect(signer.getByLabel('What does the sign say?')).toBeVisible({ timeout: 40_000 });
    await signAgain();
    await signer.getByRole('button', { name: 'Forget Good morning' }).click();
    await expect(signer.getByLabel('Phrase for Good morning')).toBeHidden();
  });
});

test('somebody can be pinned', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'Interpreted', waitingRoom: false });
  await joinAsGuest(guest, path, 'Asha');
  const pin = host.getByRole('button', { name: 'Pin Asha' });
  // Zero while the tile is moving.
  const width = async () => (await host.locator('.lk-participant-tile', { has: pin }).boundingBox())?.width ?? 0;
  await expect.poll(width).toBeGreaterThan(0);
  const before = await width();
  await pin.press('Enter');
  await expect(pin).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(width).toBeGreaterThan(before * 1.3);
  await expect(pin).toBeFocused();
});

test('every control and every caption stays on screen, whatever the screen', async ({ browser }) => {
  const host = await newPerson(browser);
  await host.setViewportSize({ width: 360, height: 700 });
  const isPageTooWide = () => host.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);

  await signUp(host, 'Hari');
  await host.getByLabel('Title').fill('On the bus');
  await host.getByRole('button', { name: 'Start now' }).click();
  await host.getByRole('switch', { name: 'I read captions' }).click();
  expect(await isPageTooWide()).toBe(false);
  await host.getByRole('button', { name: 'Join meeting' }).click();

  for (const width of [360, 640, 768, 1024]) {
    await host.setViewportSize({ width, height: 700 });
    for (const name of ['Mute', 'Stop video', 'Captions', 'Transcript', 'Chat', 'People (1)', 'Signs', 'Settings', 'Leave']) {
      await expect(host.getByRole('button', { name, exact: true }), `${name} at ${width}`).toBeInViewport({ ratio: 1 });
    }
  }
  await host.setViewportSize({ width: 700, height: 360 });
  await expect(host.getByRole('button', { name: 'Leave' })).toBeInViewport({ ratio: 1 });
  await expect(host.locator('.lk-participant-tile')).toBeInViewport({ ratio: 1 });
  await host.setViewportSize({ width: 360, height: 700 });
  const chat = host.getByRole('button', { name: 'Chat', exact: true });
  await chat.click();
  await expect(host.getByRole('heading', { name: 'Chat' })).toBeFocused();
  const captions = host.getByRole('region', { name: 'Live captions' });
  const [panel, band] = await Promise.all([host.getByRole('complementary').boundingBox(), captions.boundingBox()]);
  expect(panel!.y + panel!.height).toBeLessThanOrEqual(band!.y);
  await host.keyboard.press('Escape');
  await expect(chat).toBeFocused();

  await host.getByRole('button', { name: 'People (1)' }).click();
  await expect(host.getByRole('button', { name: 'End for all' })).toBeInViewport({ ratio: 1 });
});

test('a reader is told when somebody’s speech is missing from the captions', async ({ browser }) => {
  const host = await newPerson(browser);
  const guest = await newPerson(browser);
  const path = await startMeeting(host, { title: 'Half captioned', waitingRoom: false });
  await joinAsGuest(guest, path, 'Asha');
  await guest.getByRole('button', { name: 'Captions' }).click();
  await host.getByRole('button', { name: 'Stop captioning me' }).click();
  const notice = guest.getByText('Hari is not being captioned.');
  await expect(notice).toBeVisible();
  await host.getByRole('button', { name: 'Mute', exact: true }).click();
  await expect(notice).toBeHidden();
});
