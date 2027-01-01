# Development

[The README](../README.md) covers setup.

## Layout

| Folder | Holds |
|---|---|
| `src/app` | Routes. Pages load data on the server and pass it to components. |
| `src/components` | What people see. `ui` has the shared controls, `room` the meeting. |
| `src/client` | Browser-only logic: captions, room preferences, host controls. |
| `src/server` | Database, sessions, LiveKit and permissions. Never imported by the browser. |
| `src/shared` | Types, validation and small pure functions that both sides use. |
| `models` | What the ASL alphabet and words are trained from, and how well they do. |
| `e2e` | Whole meetings in real browsers. |

## Checks

```bash
npm run check
```

runs lint, types and unit tests. The end-to-end tests need the services running and a production build:

```bash
npm run build
```

```bash
npm run test:e2e
```

Email is caught by Mailpit. Read it at http://localhost:8025.

The tests join meetings with fake cameras through the real LiveKit server. Speech is simulated, because automated browsers have no speech service, so **test captions by hand in Chrome** after changing `useSpeechCaptions.ts`. Hand signs are tested on real photos: the fake camera shows MediaPipe's public test pictures, downloaded during the test, and moves them.

CI runs all of this and builds the Docker image.

## Conventions

- Every control has a text label. Every page must pass the axe checks in `e2e`.
- Use the colours in `src/app/globals.css`. Each is a light and dark pair. Look at any change in both themes, and in high contrast.
- Say what happened and what to do next in error messages.
- Change `prisma/schema.prisma`, then run `node --env-file=.env.local node_modules/prisma/build/index.js migrate dev --name what_changed`.
- npm 10 crashes when it resolves some test packages. To add or update one, use `npx npm@11 install`. `npm ci` works with either.
