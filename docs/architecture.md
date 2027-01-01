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

Receivers attribute a caption to the LiveKit identity that sent it, and the server attributes a saved line to the session that posted it. Neither trusts the name in the message.

The code is in `src/client/captions`.

## Hand signs

MediaPipe's gesture model runs in the signer's browser, about ten times a second. The model and its engine are served by this app, so no video leaves the device for recognition.

A sign held for 0.8 seconds is sent once as a caption of type `gesture`. Holding is measured in time, not frames, so it feels the same on any computer, and lowering the hand is what allows it to be sent again. Everyone sees signs: in the caption band if captions are on, otherwise over the video for a few seconds.

Phrases are chosen by the signer and kept in their browser.

## Getting in

`src/server/entry-policy.ts` decides whether somebody may enter: a pure function with a test for each rule. A media token is issued only after it says yes, and lasts five minutes. LiveKit renews it for people who stay connected.

- An account holder is identified by their session, and a guest by a signed cookie that is valid for one meeting per entry.
- With the waiting room on, a `MeetingParticipant` row stays `pending` until the host answers. The guest's page and the host's page both poll for the answer.
- Removing someone is recorded in the database before LiveKit disconnects them, so they cannot rejoin in between. Until their last media token has expired, the host's page keeps checking that they stay out.

A guest who clears their cookies is a new person to Samjho. To keep a removed guest out for certain, use the waiting room or the lock.

## Transcripts

Only the host can read a transcript. For anyone else the page does not exist. Lines are accepted from admitted people, and for one minute after the meeting ends so that last words arrive. Chat is not saved.

Deleting a meeting deletes its transcript. Deleting an account deletes its meetings.

## Requests

`src/proxy.ts` runs before every page and API route. It sets the security headers, limits requests per address and redirects signed-out visitors. It is a convenience, not the guard: each route and action checks permission itself.

Its Content Security Policy gives each response a fresh nonce. Only scripts carrying it run, and pages can connect only to this app and to LiveKit. Because of the nonce, every page is rendered per request.

The rate limiter counts in memory, so run one app instance. Running several needs a shared counter first.
