import AxeBuilder from '@axe-core/playwright';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium, expect, type Browser, type Page } from '@playwright/test';

declare global {
  interface Window {
    /** Stands in for the browser's speech service, which automated browsers do not have. */
    fakeSpeech: { listening: boolean; say: (text: string, final: boolean) => void };
  }
}

function installFakeSpeech() {
  class FakeSpeechRecognition {
    onresult: ((event: unknown) => void) | null = null;
    onend: (() => void) | null = null;
    start() {
      window.fakeSpeech.listening = true;
      window.fakeSpeech.say = (text, isFinal) =>
        this.onresult?.({ resultIndex: 0, results: [{ isFinal, 0: { transcript: text, confidence: 0.95 } }] });
    }
    stop() {
      window.fakeSpeech.listening = false;
      this.onend?.();
    }
  }
  window.fakeSpeech = { listening: false, say: () => {} };
  Object.assign(window, { SpeechRecognition: FakeSpeechRecognition });
}

const octet = () => 1 + Math.floor(Math.random() * 254);

/** A separate browser profile: its own cookies, storage and sign-in. */
export async function newPerson(browser: Browser) {
  const context = await browser.newContext({
    baseURL: 'http://localhost:3000',
    permissions: ['camera', 'microphone', 'clipboard-read', 'clipboard-write'],
    // Each person has their own address, as they would behind a real proxy.
    extraHTTPHeaders: { 'x-forwarded-for': `10.${octet()}.${octet()}.${octet()}` },
  });
  await context.addInitScript(installFakeSpeech);
  return context.newPage();
}

/** MediaPipe's own public test photos of real hands. */
const HAND_PHOTOS = 'https://storage.googleapis.com/mediapipe-tasks/gesture_recognizer';

/** A browser whose camera is pointed at a photo of a hand. Chromium shows black for photos with an odd width, as the other two have. */
export async function browserSeeing(photo: 'thumbs_up' | 'victory') {
  const response = await fetch(`${HAND_PHOTOS}/${photo}.jpg`);
  if (!response.ok) throw new Error(`The photo of ${photo} could not be downloaded: ${response.status}`);
  const frame = Buffer.from(await response.arrayBuffer());
  const file = path.join(await mkdtemp(path.join(tmpdir(), 'samjho-')), `${photo}.mjpeg`);
  // An MJPEG video is JPEGs one after another.
  await writeFile(file, Buffer.concat(Array<Buffer>(30).fill(frame)));
  return chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${file}`],
  });
}

export const PASSWORD = 'correct-horse-battery';

/** Creates an account and returns its email address. */
export async function signUp(page: Page, name: string) {
  const email = `${name.toLowerCase()}-${crypto.randomUUID()}@example.com`;
  await page.goto('/sign-up');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Your meetings' })).toBeVisible();
  return email;
}

/** Starts a meeting as a new host and returns its path. */
export async function startMeeting(page: Page, options: { title: string; waitingRoom: boolean }) {
  await signUp(page, 'Hari');
  await page.getByLabel('Title').fill(options.title);
  if (!options.waitingRoom) await page.getByRole('switch', { name: 'Waiting room' }).click();
  await page.getByRole('button', { name: 'Start now' }).click();
  await page.getByRole('button', { name: 'Join meeting' }).click();
  await expect(page.getByRole('button', { name: 'People (1)' })).toBeVisible();
  return new URL(page.url()).pathname;
}

export async function joinAsGuest(page: Page, path: string, name: string) {
  await page.goto(path);
  await page.getByLabel('Your name').fill(name);
  await page.getByRole('button', { name: 'Join meeting' }).click();
}

export async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.html) }))).toEqual([]);
}
