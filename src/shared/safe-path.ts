/** A same-site path to continue to after signing in, never another website. */
export function safeNextPath(requested: unknown) {
  if (typeof requested !== 'string' || !requested.startsWith('/')) return '/dashboard';
  const url = new URL(requested, 'http://internal');
  // "/.//example.com" becomes "//example.com", which browsers take for another website.
  return url.origin === 'http://internal' && !url.pathname.startsWith('//') ? `${url.pathname}${url.search}` : '/dashboard';
}
