import Link from 'next/link';
import type { ReactNode } from 'react';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { CaptionDemo } from '@/components/landing/CaptionDemo';
import { buttonClass } from '@/components/ui/Button';
import { ThemeToggle } from '@/components/ui/ThemeControls';
import { HAND_SIGNS } from '@/shared/gestures';

export default function HomePage() {
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-8">
      <header className="flex items-center justify-between py-4">
        <BrandLogo />
        <nav aria-label="Account" className="flex gap-2">
          <ThemeToggle />
          <Link href="/sign-in" className={buttonClass({ variant: 'quiet' })}>Sign in</Link>
          <Link href="/sign-up" className={buttonClass({ variant: 'secondary' }, 'max-sm:hidden')}>Create account</Link>
        </nav>
      </header>

      <main>
        <section className="pt-10 pb-8 sm:pt-20">
          <h1 className="text-5xl font-bold tracking-tight sm:text-7xl">Meetings you can read</h1>
          <p className="mt-5 max-w-2xl text-xl">
            Samjho is video calling built around captions. When one person turns them on, everyone who speaks is
            captioned for them.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/sign-up" className={buttonClass({ size: 'lg' })}>Start a meeting</Link>
          </div>
          <p className="mt-3 text-muted">Guests join from a link. They do not need an account.</p>
        </section>

        <CaptionDemo />

        <Topic title="Captions that work for the person reading them">
          <Point title="One button captions the whole room">
            Turn captions on and everyone who speaks is captioned for you. They see who it is for, and set nothing up.
          </Point>
          <Point title="Never over a face or hands">
            Captions have their own space outside the video, so you can lip-read, follow signing and read at once.
          </Point>
          <Point title="A colour for each speaker">
            As in broadcast subtitles, you can see who is talking without looking for a name. Text goes up to 36 pixels.
          </Point>
          <Point title="Look away and scroll back">
            The running transcript keeps everything captioned since you joined. Hosts can download it afterwards.
          </Point>
        </Topic>

        <section className="grid gap-8 py-14 lg:grid-cols-[18rem_1fr] lg:gap-16">
          <div>
            <h2 className="text-3xl font-bold">Say it with your hand</h2>
            <p className="mt-3">
              Sign to your camera and everyone sees the phrase, even with captions off. Seven signs are ready to use,
              with 250 words and the alphabet of American Sign Language. Teach Samjho any other by showing it three times,
              held or moving, from any sign language.
            </p>
          </div>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3 lg:grid-cols-4">
            {HAND_SIGNS.map((sign) => (
              <li key={sign.type} className="rounded-xl bg-raised px-3 py-5 text-center">
                <span role="img" aria-label={sign.name} className="text-4xl">{sign.picture}</span>
                <p className="mt-2 font-semibold">{sign.phrase}</p>
              </li>
            ))}
          </ul>
        </section>

        <Topic title="Control for the host">
          <Point title="Waiting room">Let people in one at a time, or turn it off for an open door.</Point>
          <Point title="Lock, mute and remove">Close the meeting to newcomers, silence a noisy microphone, or take somebody out.</Point>
          <Point title="Your server">Accounts, transcripts and video all run on infrastructure you host.</Point>
        </Topic>

        <Topic title="What to know before you rely on it">
          <Point title="Speakers need Chrome or Edge">
            Speech is captioned by the speaker’s browser. Anyone can read captions in any modern browser, but somebody
            speaking from Firefox will not be captioned, and Samjho tells them so.
          </Point>
          <Point title="Captions make mistakes">
            Accuracy depends on the microphone, accent and language. For medical, legal or exam settings, book a human
            captioner or interpreter.
          </Point>
          <Point title="Hand signs are not sign language">
            Samjho reads one sign at a time, makes mistakes, and asks when it is unsure. It cannot follow a signed
            conversation. For that, pin an interpreter’s video so it stays large.
          </Point>
          <Point title="Speech goes to the browser’s maker">
            While you are being captioned, Chrome and Edge send your microphone audio to their own speech service. You
            can refuse.
          </Point>
        </Topic>
      </main>

      <footer className="flex flex-wrap items-center justify-between gap-4 border-t py-8 text-muted">
        <p><span lang="hi">समझो</span> (samjho) is Hindi for “understand”.</p>
        <p>© {new Date().getFullYear()} Samjho</p>
      </footer>
    </div>
  );
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-8 py-14 lg:grid-cols-[18rem_1fr] lg:gap-16">
      <h2 className="text-3xl font-bold">{title}</h2>
      <dl className="grid gap-x-12 gap-y-8 sm:grid-cols-2">{children}</dl>
    </section>
  );
}

function Point({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-lg font-bold">{title}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
