# Architecture

One Next.js app serves the pages and the API. PostgreSQL holds accounts, meetings and transcripts. LiveKit carries audio, video and live caption packets between browsers.

```
browser ── pages, API ──▶ Next.js ──▶ PostgreSQL
   │                         │
   └── audio, video, ──▶ LiveKit ◀── tokens, mute, remove, end
       captions, chat
```

## Captions

Each speaker's own browser recognises their speech, so captions already know who is talking.

1. Someone turns captions on. Their browser tells the room every 5 seconds that captions are needed.
2. Every other browser starts recognising its user's speech, but only while the microphone is on and the user has not opted out. The speaker sees who it is for and can stop it.
3. Unfinished phrases are sent as they form. They may be lost, because the next one replaces them. Finished lines are sent reliably.
4. The speaker's browser queues finished lines and saves them to the server in batches, retrying until the server confirms. Each line has an id, so a retry never creates a duplicate.

If somebody is unmuted but cannot be captioned, or has opted out, their browser tells the room and readers see a notice. Otherwise silence and missing captions would look the same.

Receivers attribute a caption to the LiveKit identity that sent it, and the server attributes a saved line to the session that posted it. Neither trusts the name in the message.

The code is in `src/client/captions`.

## Hand signs

Everything happens in the signer's browser, and the model and its engine are served by this app, so no video leaves the device for recognition. The code is in `src/client/signs`.

1. `sign-worker.ts` runs MediaPipe in a background thread, up to 20 times a second. It finds 21 joints on each of two hands, and names seven built-in handshapes. It uses the graphics chip if that is quick, otherwise the processor.
2. `movement.ts` turns joints into something comparable: handshapes and paths measured in the signer's own palms, so distance from the camera, place in the picture and speed do not matter. A wrist turned by up to 15 degrees does not either. Two movements are compared with dynamic time warping.
3. `alphabet.ts` reads the ASL alphabet, when the signer turns spelling on. A small network, trained here on [public samples](../models/asl-alphabet/README.md), names the letter. It stays silent when unsure, or when the hand is unlike every example of that letter. `speller.ts` joins held letters into words, which readers see growing and which are finished when the hand is lowered.
4. `word-network.ts` reads 250 ASL words, when the signer chooses them. From the hands coming into view to their being lowered, joints are measured from the face, which the worker looks for four times a second in this mode only. A small network, trained here on [recordings of Deaf signers](../models/asl-words/README.md), names the word. `word-writer.ts` writes it down if the network is sure, and otherwise offers up to three to choose from.
5. `sign-reader.ts` decides which of the signer's own signs was made. A still sign is sent after 0.8 seconds. A hand that leaves the place where it began to hold starts that time again. A moving sign is sent when the hands stop, in case it is only the start of a longer one. Either is sent once, until the hand changes.

Seven signs are built in. All others are taught. The signer says whether the sign moves or is held, because one recording cannot tell a quick movement from a hand on its way up. Three recordings then set both the sign and how much it may vary. Taught signs are kept in the browser as joint positions, never video, and can be saved to a file and shared. A file is a plain list of signs, so a set for one sign language can be built up by its signers and passed around.

What this cannot do: follow sentences, or tell apart signs that differ only in the face. Taught signs that differ only in where they are made on the body look the same too. Another language needs a model trained on its own signers, and [the notes on ASL words](../models/asl-words/README.md) say how to add one.

Signs are sent as captions of type `gesture`. Everyone sees them: in the caption band if captions are on, otherwise in a row under the video. Nothing is drawn over the video, where it could hide a face or hands.

## Getting in

`src/server/entry-policy.ts` decides whether somebody may enter: a pure function with a test for each rule. A media token is issued only after it says yes.

- An account holder is identified by their session, and a guest by a signed cookie that is valid for one meeting per entry.
- With the waiting room on, a `MeetingParticipant` row stays `pending` until the host answers. The guest's page and the host's page both poll for the answer.
- Removing someone is recorded in the database before LiveKit disconnects them, so they cannot rejoin in between.

A token alone proves little, because LiveKit gives everyone who connects a new one without asking this app. Two things close that gap:

- LiveKit reports each arrival to `/api/livekit/webhook`, which disconnects anyone the host removed. The host's page checks too, in case a report is lost.
- LiveKit does not create rooms by itself (`auto_create: false`). Only the app opens one, so an old token cannot reopen an ended meeting.

A guest who clears their cookies is a new person to Samjho. To keep a removed guest out for certain, use the waiting room or the lock.

## Transcripts

Only the host can read a transcript. For anyone else the page does not exist. Lines are accepted from admitted people, and for one minute after the meeting ends so that last words arrive. Chat is not saved.

One person can add at most 5,000 lines to a meeting, so nobody can fill the disk or crowd out the others.

Deleting a meeting deletes its transcript. Deleting an account deletes its meetings.

## Requests

`src/proxy.ts` runs before every page and API route. It sets the security headers, limits requests per address, refuses API calls made from other websites and redirects signed-out visitors. It is a convenience, not the guard: each route and action checks permission itself.

Its Content Security Policy gives each response a fresh nonce. Only scripts carrying it run, and pages can connect only to this app and to LiveKit. Because of the nonce, every page is rendered per request.

Signing up with an address that already has an account says so. Hiding that would need email verification, which Samjho does not have yet.

The rate limiter counts in memory, so run one app instance. Running several needs a shared counter first.
