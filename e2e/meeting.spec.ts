import { expect, test } from '@playwright/test';
import { expectAccessible, giveCamera, joinAsGuest, newPerson, signUp, startMeeting } from './helpers';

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
  await joinAsGuest(guest, path, 'Mallory');
  await expect(guest.getByRole('heading', { name: 'Waiting for the host' })).toBeVisible();
  expect(await post(`${api}/transcript`, { lines })).toBe(403);
  expect(await post(`${api}/host`, { action: 'settings', waitingRoom: false })).toBe(401);

  await signUp(guest, 'Mallory');
  expect(await post(`${api}/host`, { action: 'settings', waitingRoom: false })).toBe(403);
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

  await test.step('a hand that stays up is not sent again', async () => {
    await expect(popup).not.toContainText('I agree', { timeout: 20_000 });
    await reader.getByRole('button', { name: 'Transcript' }).click();
    await expect(reader.getByText('I agree')).toHaveCount(1);
  });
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
  for (const take of [1, 2, 3]) {
    await expect(signer.getByText(`Example ${take} of 3`)).toBeVisible();
    await signer.evaluate(() => window.fakeHand.reset());
    await expect(signer.getByText('Sign now')).toBeVisible();
    await signer.evaluate((ms) => window.fakeHand.sweep(ms), 1_100 + take * 100);
  }
  await expect(signer.getByText('Learned “Good morning”.')).toBeVisible();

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

test('on a phone, every control is on screen', async ({ browser }) => {
  const host = await newPerson(browser);
  await host.setViewportSize({ width: 360, height: 700 });
  await startMeeting(host, { title: 'On the bus', waitingRoom: false });
  for (const name of ['Mute', 'Stop video', 'Captions', 'Transcript', 'Chat', 'People (1)', 'Signs', 'Settings', 'Leave']) {
    await expect(host.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  }
  await host.getByRole('button', { name: 'People (1)' }).click();
  await expect(host.getByRole('button', { name: 'End for all' })).toBeInViewport({ ratio: 1 });
});
