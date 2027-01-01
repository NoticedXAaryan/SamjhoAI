import AxeBuilder from '@axe-core/playwright';
import { expect, type Browser, type Page } from '@playwright/test';

declare global {
  interface Window {
    /** Stands in for the browser's speech service, which automated browsers do not have. */
    fakeSpeech: { listening: boolean; say: (text: string, final: boolean) => void };
    fakeHand: { show: (visible: boolean) => void; sweep: (ms: number) => Promise<void>; reset: () => void };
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
const HAND_PHOTOS = {
  thumb: 'https://storage.googleapis.com/mediapipe-tasks/gesture_recognizer/thumbs_up.jpg',
  fist: 'https://storage.googleapis.com/mediapipe-assets/fist.jpg',
};

/** Points this person's camera at a photo of a hand, which the test can move, hide and show. */
export async function giveCamera(page: Page, hand: keyof typeof HAND_PHOTOS) {
  const response = await fetch(HAND_PHOTOS[hand]);
  if (!response.ok) throw new Error(`The photo of a ${hand} could not be downloaded: ${response.status}`);
  const photo = `data:image/jpeg;base64,${Buffer.from(await response.arrayBuffer()).toString('base64')}`;
  await page.addInitScript((source) => {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 540;
    const context = canvas.getContext('2d')!;
    const image = new Image();
    image.src = source;
    const size = 360;
    const place = { x: 40, y: 90, visible: true };
    setInterval(() => {
      context.fillStyle = '#556';
      context.fillRect(0, 0, canvas.width, canvas.height);
      if (place.visible) context.drawImage(image, place.x, place.y, (size * image.width) / image.height, size);
    }, 33);
    window.fakeHand = {
      show: (visible) => { place.visible = visible; },
      sweep: (ms) => new Promise((resolve) => {
        const started = performance.now();
        const timer = setInterval(() => {
          const progress = Math.min(1, (performance.now() - started) / ms);
          place.x = 40 + progress * 440;
          if (progress < 1) return;
          clearInterval(timer);
          resolve();
        }, 16);
      }),
      reset: () => { place.x = 40; },
    };
    const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const stream = new MediaStream(constraints?.video ? canvas.captureStream(30).getVideoTracks() : []);
      if (constraints?.audio) (await original({ audio: constraints.audio })).getTracks().forEach((track) => stream.addTrack(track));
      return stream;
    };
  }, photo);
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

/** The server's next answer to this person's request to join, media token and all. */
export async function keepToken(page: Page) {
  return (await page.waitForResponse((response) => response.url().endsWith('/api/livekit/token') && response.ok())).text();
}

/** Skips the server's check, as somebody would who kept their token and connects with a program of their own. */
export async function reuseToken(page: Page, body: string) {
  await page.route('**/api/livekit/token', (route) => route.fulfill({ contentType: 'application/json', body }));
}

export async function expectAccessible(page: Page) {
  // Next.js sends the title a moment after the page.
  await expect(page).toHaveTitle(/./);
  const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, nodes: nodes.map((node) => node.html) }))).toEqual([]);
}
