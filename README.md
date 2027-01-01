# Samjho

Video meetings you can read. When one person turns captions on, everyone who speaks is captioned for them.

![Samjho: meetings you can read](src/app/opengraph-image.png)

- **Captions beside the video, never over it.** Lip-readers and signers need to see faces and hands.
- **One colour per speaker**, large text, and a running transcript to scroll back through.
- **Private until needed.** Nobody's speech is recognised unless someone in the meeting needs captions and the speaker's microphone is on.
- **Sign 250 everyday ASL words**, or spell any other with the ASL alphabet, and everyone reads them as you go.
- **Hand signs become words.** Seven are built in. Teach any other, held or moving, from any sign language, by showing it three times.
- **Light, dark and high contrast.** Pin an interpreter so they stay large.
- **Guests join from a link** with a name and no account. Hosts have a waiting room, a lock, mute and remove.
- **Runs on your own server**: Next.js, PostgreSQL and [LiveKit](https://livekit.io).

## Run it

You need Node.js 22 and Docker.

```bash
npm ci
cp .env.example .env.local
npm run services   # PostgreSQL, LiveKit and a mail catcher, in Docker
npm run migrate
npm run dev
```

Open http://localhost:3000, create an account and start a meeting. To be your own guest, open the meeting link in a private window.

## Limits

- Speakers are captioned only in Chrome and Edge, which send audio to their maker's speech service. Reading captions works in any modern browser.
- Automatic captions make mistakes. Do not rely on them alone for medical, legal or exam settings.
- Hand signs are recognised one at a time, from the hands alone. This is not sign-language interpretation.
- American Sign Language is read as single words and letters, not sentences. For people it has never seen, it names the right word three times in four, and asks when it is unsure. [How well it reads words](models/asl-words/README.md) and [letters](models/asl-alphabet/README.md).
- There is no email verification, recording or translation yet.

## Documentation

- [Architecture](docs/architecture.md): how captions, entry and transcripts work, and why
- [Development](docs/development.md): layout, checks and conventions
- [Self-hosting](docs/self-hosting.md): deploying, upgrading and backing up

Proprietary. See [LICENSE](LICENSE).
