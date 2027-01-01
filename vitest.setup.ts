// jsdom has no screen, so it has no colour scheme to ask about.
window.matchMedia ??= (media: string) => Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList;
