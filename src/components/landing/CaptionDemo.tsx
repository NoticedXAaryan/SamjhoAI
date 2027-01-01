import { Hand } from 'lucide-react';

const WORD_MS = 260;

const script = [
  { speaker: 'Meera', color: 'var(--speaker-0)', text: 'The venue confirmed this morning, so we can open on Thursday.' },
  { speaker: 'Arjun', color: 'var(--speaker-1)', text: 'Thursday works. I will tell the printers after this call.' },
  { speaker: 'Sana', color: 'var(--speaker-2)', text: 'Yes', sign: true },
  { speaker: 'Meera', color: 'var(--speaker-0)', text: 'Great. Sana, can you send the seating plan today?' },
].map((line, index, all) => ({
  ...line,
  words: line.text.split(' '),
  firstWord: all.slice(0, index).reduce((count, earlier) => count + earlier.text.split(' ').length, 0),
}));

const spokenAt = (word: number) => ({ animationDelay: `${word * WORD_MS}ms` });

/** The product's own captions, played once at speaking pace. Pure CSS, and still for reduced motion. */
export function CaptionDemo() {
  return (
    <div className="night rounded-2xl border px-5 py-8 sm:px-10 sm:py-12">
      <p className="sr-only">Example captions. {script.map((line) => `${line.speaker}: ${line.text}`).join(' ')}</p>
      <div aria-hidden className="space-y-3 text-2xl leading-snug sm:text-4xl">
        {script.map((line) => (
          <p key={line.firstWord}>
            <span className="spoken font-bold" style={{ color: line.color, ...spokenAt(line.firstWord) }}>
              {line.speaker}:{' '}{line.sign && <Hand className="mr-2 inline size-[0.9em]" />}
            </span>
            {line.words.map((word, index) => (
              <span key={index} className="spoken" style={spokenAt(line.firstWord + index)}>{word} </span>
            ))}
          </p>
        ))}
      </div>
    </div>
  );
}
