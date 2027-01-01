// jsdom has no screen, so it has no colour scheme to ask about.
window.matchMedia ??= (media: string) => Object.assign(new EventTarget(), { matches: false, media }) as MediaQueryList;

// Radix measures its controls with this, and jsdom does not have it.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
