'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Reading } from '@/client/signs/hands';
import { movementFrom, type Kind, type Movement } from '@/client/signs/movement';
import { describeProblem, EXAMPLES, learn } from '@/client/signs/taught-signs';
import { addSign } from '@/client/signs/taught-store';
import type { HandSigns } from '@/client/signs/useHandSigns';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { FormMessage, type Message } from '@/components/ui/FormMessage';
import { MAX_PHRASE_LENGTH } from '@/shared/gestures';
import { HandPreview } from './HandPreview';

const COUNT_MS = 800;
const RECORD_MS = 2_500;
const DONE_MS = 700;
/** A slow computer is given longer, up to twice as long, to see enough of the sign. */
const ENOUGH_READINGS = 8;
/** An example that could not be used is asked for again this often. */
const RETRIES = 3;

const kinds: { kind: Kind; label: string }[] = [
  { kind: 'moving', label: 'It moves' },
  { kind: 'held', label: 'It is held still' },
];

interface Step {
  take: number;
  /** Seconds to go, then what is happening. */
  now: number | 'sign' | 'done';
  /** What was wrong with the recording before this one. */
  problem: string | null;
}

/** Waits, or returns at once when the lesson is stopped. */
const wait = (ms: number, signal: AbortSignal) => new Promise<void>((resolve) => {
  if (signal.aborted) return resolve();
  const timer = setTimeout(resolve, ms);
  signal.addEventListener('abort', () => {
    clearTimeout(timer);
    resolve();
  }, { once: true });
});

const unavailable: Partial<Record<HandSigns['state'], string>> = {
  off: 'Turn on hand signs to teach Samjho a sign.',
  'no-camera': 'Turn on your camera to teach Samjho a sign.',
  loading: 'Getting ready…',
  failed: 'Hand signs stopped working.',
};

/** Learns a sign from a few recordings of it. */
export function TeachSign({ signs }: { signs: HandSigns }) {
  const { state, camera, watch, setTeaching, retry } = signs;
  const [phrase, setPhrase] = useState('');
  const [kind, setKind] = useState<Kind>('moving');
  const [step, setStep] = useState<Step | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const lesson = useRef<AbortController | null>(null);
  const top = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state !== 'ready') return;
    return () => {
      if (!lesson.current) return;
      lesson.current.abort();
      setMessage({ text: 'Teaching stopped, because the camera or hand signs went off.', failed: true });
    };
  }, [state]);

  async function record(signal: AbortSignal) {
    const readings: Reading[] = [];
    const stop = watch((reading) => readings.push(reading));
    await wait(RECORD_MS, signal);
    for (let extra = 0; extra < RECORD_MS && readings.length < ENOUGH_READINGS && !signal.aborted; extra += 100) await wait(100, signal);
    stop();
    return readings;
  }

  /** Null when it was stopped. */
  async function takeExamples(signal: AbortSignal): Promise<Movement[] | { problem: string } | null> {
    const examples: Movement[] = [];
    let problem: string | null = null;
    for (let attempt = 0; attempt < EXAMPLES + RETRIES; attempt++) {
      const take = examples.length + 1;
      for (let count = 3; count > 0; count--) {
        setStep({ take, now: count, problem });
        await wait(COUNT_MS, signal);
      }
      if (signal.aborted) return null;
      setStep({ take, now: 'sign', problem: null });
      const example = movementFrom(await record(signal), kind);
      if (signal.aborted) return null;
      if (typeof example === 'string') {
        problem = describeProblem(example);
        // Most likely the wrong choice was made above, and trying again would not help.
        if (example !== 'not-seen' && take === 1) return { problem };
        continue;
      }
      problem = null;
      setStep({ take, now: 'done', problem });
      await wait(DONE_MS, signal);
      if (examples.push(example) === EXAMPLES) return examples;
    }
    return { problem: `${problem} Move back a little, or find more light, and teach it again.` };
  }

  async function teach(event: FormEvent) {
    event.preventDefault();
    const controller = new AbortController();
    lesson.current = controller;
    setMessage(null);
    setTeaching(true);
    // The button is below the picture and the countdown, which may be out of view.
    top.current?.scrollIntoView();
    const examples = await takeExamples(controller.signal);
    lesson.current = null;
    setStep(null);
    setTeaching(false);
    if (!examples || controller.signal.aborted) return;

    const learned = 'problem' in examples ? examples : learn(examples);
    const name = phrase.trim();
    if ('problem' in learned) {
      setMessage({ text: learned.problem, failed: true });
    } else if (addSign({ id: crypto.randomUUID(), phrase: name, ...learned })) {
      setMessage({ text: `Learned “${name}”. Lower your hand, then try it.`, failed: false });
      setPhrase('');
    } else {
      setMessage({ text: 'This browser has no room for more signs. Delete one first.', failed: true });
    }
  }

  if (state !== 'ready') {
    return (
      <div className="space-y-3">
        <p>{unavailable[state]}</p>
        {state === 'failed' && <Button size="sm" variant="secondary" onClick={retry}>Try again</Button>}
        <FormMessage message={message} />
      </div>
    );
  }

  const example = step && `Example ${step.take} of ${EXAMPLES}`;
  return (
    <form ref={top} onSubmit={(event) => void teach(event)} className="scroll-mt-4 space-y-4">
      <HandPreview camera={camera} watch={watch} />
      {/* Numbers that change every second would still be read out when the recording has begun. */}
      <p role="status" aria-label="Lesson" className="sr-only">
        {step && (step.now === 'sign' ? 'Sign now' : step.now === 'done' ? 'Got it' : `${step.problem ?? ''} ${example}. Get ready.`)}
      </p>
      {step && (
        <div aria-hidden className="relative overflow-hidden rounded-lg bg-accent px-3 py-3 text-center text-accent-ink">
          <p>{step.problem ?? example}</p>
          <p className="text-4xl font-bold">{step.now === 'sign' ? 'Sign now' : step.now === 'done' ? 'Got it' : step.now}</p>
          {step.now === 'sign' && (
            <span
              className="absolute inset-x-0 bottom-0 h-2 origin-left bg-accent-ink"
              style={{ animation: `hold ${RECORD_MS}ms linear` }}
            />
          )}
        </div>
      )}
      <FormMessage message={message} />
      <Field
        label="What does the sign say?"
        hint="Any sign, from any sign language, with one hand or two. You will make it three times."
        placeholder="Good morning"
        required
        maxLength={MAX_PHRASE_LENGTH}
        value={phrase}
        onChange={(event) => setPhrase(event.target.value)}
      />
      <fieldset disabled={Boolean(step)}>
        <legend className="font-semibold">How is it made?</legend>
        <div className="mt-1 flex flex-wrap gap-x-6">
          {kinds.map((option) => (
            <label key={option.kind} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="kind"
                className="size-5 accent-accent"
                checked={kind === option.kind}
                onChange={() => setKind(option.kind)}
              />
              {option.label}
            </label>
          ))}
        </div>
      </fieldset>
      {/* Keys, because one button that turned into the other during a click would submit the form. */}
      {step
        ? <Button key="stop" variant="secondary" className="w-full" onClick={() => lesson.current?.abort()}>Stop teaching</Button>
        : <Button key="teach" type="submit" className="w-full" disabled={!phrase.trim()}>Teach this sign</Button>}
    </form>
  );
}
