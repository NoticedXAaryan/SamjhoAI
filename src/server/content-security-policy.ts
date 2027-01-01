/** LiveKit Cloud moves a connection to the nearest of its own regional hosts. */
const LIVEKIT_CLOUD = '.livekit.cloud';

function liveKitSources(liveKitUrl: string) {
  const { host, protocol } = new URL(liveKitUrl);
  const schemes = protocol === 'wss:' ? ['wss:', 'https:'] : ['ws:', 'http:'];
  const hosts = host.endsWith(LIVEKIT_CLOUD) ? [host, `*${LIVEKIT_CLOUD}`] : [host];
  return hosts.flatMap((name) => schemes.map((scheme) => `${scheme}//${name}`));
}

/**
 * Only scripts that carry this response's nonce may run, and the page may only
 * talk to us and to the media server.
 */
export function contentSecurityPolicy({ nonce, liveKitUrl, development }: {
  nonce: string;
  liveKitUrl: string;
  development: boolean;
}) {
  return Object.entries({
    'default-src': ["'self'"],
    // The hand-sign engine is WebAssembly. React needs eval for stack traces in development.
    'script-src': ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", "'wasm-unsafe-eval'", ...(development ? ["'unsafe-eval'"] : [])],
    // Speaker colours are style attributes, which nonces do not cover.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'media-src': ["'self'", 'blob:'],
    'connect-src': ["'self'", ...liveKitSources(liveKitUrl), ...(development ? ['ws://localhost:*'] : [])],
    'worker-src': ["'self'", 'blob:'],
    'object-src': ["'none'"],
    'base-uri': ["'none'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
  }).map(([name, sources]) => `${name} ${sources.join(' ')}`).join('; ');
}
