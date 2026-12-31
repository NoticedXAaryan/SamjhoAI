export function isProtectedPath(pathname: string) {
  const isDashboard = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const isMeetingIndex = pathname === '/meeting';
  const isTranscript = /^\/meeting\/[^/]+\/transcript(?:\/|$)/.test(pathname);
  return isDashboard || isMeetingIndex || isTranscript;
}
