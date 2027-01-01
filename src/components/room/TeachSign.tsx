'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Reading } from '@/client/signs/hands';
import { movementFrom } from '@/client/signs/movement';
import { EXAMPLES, learn, NOT_SEEN } from '@/client/signs/taught-signs';
import { addSign } from '@/client/signs/taught-store';
import type { HandSigns } from '@/client/signs/useHandSigns';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { FormMessage, type Message } from '@/components/ui/FormMessage';
import { MAX_PHRASE_LENGTH } from '@/shared/gestures';
import { HandPreview } from './HandPreview';

const RECORD_MS = 2_500;
/** A slow computer is given longer, up to twice as long, to see enough of the sign. */
const ENOUGH_READINGS = 8;
/** An example in which the hand could not be followed is asked for again this often. */
const RETRIES = 3;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Learns a sign from a few recordings of it. */
export function TeachSign({ signs }: { signs: HandSigns }) {
  const { camera, watch, setTeaching } = signs;
  const [phrase, setPhrase] = useState('');
  const [step, setStep] = useState<{ take: number; count: number; again: boolean } | null>(null);
  const [message, setMessage] = useState<Message | null>(null);
  const gone = useRef(false);

  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      setTeaching(false);
    };
  }, [setTeaching]);

  async function record() {
    const readings: Reading[] = [];
    const stop = watch((reading) => readings.push(reading));
    await wait(RECORD_MS);
    for (let extra = 0; extra < RECORD_MS && readings.length < ENOUGH_READINGS && !gone.current; extra += 100) await wait(100);
    stop();
    return readings;
  }

  async function teach(event: FormEvent) {
    event.preventDefault();
    setMessage(null);
    setTeaching(true);
    const takes: Reading[][] = [];
    let failed = false;
    for (let attempt = 1; takes.length < EXAMPLES && attempt <= EXAMPLES + RETRIES && !gone.current; attempt++) {
      const take = takes.length + 1;
      for (let count = 3; count > 0 && !gone.current; count--) {
        setStep({ take, count, again: failed });
        await wait(700);
      }
      setStep({ take, count: 0, again: failed });
      const readings = await record();
      failed = !movementFrom(readings);
      if (!failed) takes.push(readings);
    }
    if (gone.current) return;
    setStep(null);
    setTeaching(false);

    const lesson = takes.length === EXAMPLES ? learn(takes) : { problem: NOT_SEEN };
    if ('problem' in lesson) {
      setMessage({ text: lesson.problem, failed: true });
    } else if (addSign({ id: crypto.randomUUID(), phrase: phrase.trim(), ...lesson })) {
      setMessage({ text: `Learned “${phrase.trim()}”. Lower your hand, then try it.`, failed: false });
      setPhrase('');
    } else {
      setMessage({ text: 'This browser has no room for more signs. Delete one first.', failed: true });
    }
  }

  return (
    <form onSubmit={(event) => void teach(event)} className="space-y-3">
      <HandPreview camera={camera} watch={watch} />
      {step && (
        <p role="status" className="rounded-lg bg-accent px-3 py-2 text-center text-xl font-bold text-accent-ink">
          {step.count > 0
            ? `${step.again ? 'Your hand was hard to see. Again: example' : 'Example'} ${step.take} of ${EXAMPLES} in ${step.count}…`
            : 'Sign now'}
        </p>
      )}
      <Field
        label="What does the sign say?"
        hint="Any sign, from any sign language: held or moving, with one hand or two. You will make it three times."
        placeholder="Good morning"
        required
        maxLength={MAX_PHRASE_LENGTH}
        value={phrase}
        onChange={(event) => setPhrase(event.target.value)}
      />
      <FormMessage message={message} />
      <Button type="submit" className="w-full" disabled={Boolean(step) || !phrase.trim()}>Teach this sign</Button>
    </form>
  );
}
