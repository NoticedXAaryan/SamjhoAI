// Copies files that other packages own to where the app serves them.
// Written in Node so that it also runs on Windows.
import { cpSync, existsSync, mkdirSync } from 'node:fs';

const WASM = 'node_modules/@mediapipe/tasks-vision/wasm';

/** After an install: the hand-sign engine, which must match the installed package exactly. */
function engine() {
  mkdirSync('public/mediapipe', { recursive: true });
  for (const build of ['vision_wasm_internal', 'vision_wasm_nosimd_internal']) {
    for (const extension of ['js', 'wasm']) {
      cpSync(`${WASM}/${build}.${extension}`, `public/mediapipe/${build}.${extension}`);
    }
  }
}

/** After a build: Next.js leaves static files out of its standalone server. */
function standalone() {
  if (!existsSync('.next/standalone')) return;
  cpSync('public', '.next/standalone/public', { recursive: true });
  cpSync('.next/static', '.next/standalone/.next/static', { recursive: true });
}

const [step] = process.argv.slice(2);
if (step === 'engine') engine();
else if (step === 'standalone') standalone();
else throw new Error('Usage: node scripts/copy-assets.mjs engine|standalone');
