import { NextResponse, type NextRequest } from 'next/server';
import { auth, CLIENT_ADDRESS_HEADER } from '@/server/auth';
import { contentSecurityPolicy } from '@/server/content-security-policy';
import { getAuthEnvironment, getPublicLiveKitUrl } from '@/server/env';
import { clientAddress, limitFor, RateLimiter } from '@/server/rate-limit';
import { isProtectedPath } from '@/shared/route-access';

const limiter = new RateLimiter();

const securityHeaders = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self)',
};

export default async function proxy(request: NextRequest) {
  const policy = contentSecurityPolicy({
    nonce: crypto.randomUUID(),
    liveKitUrl: getPublicLiveKitUrl(),
    development: process.env.NODE_ENV === 'development',
  });
  const address = clientAddress(request.headers);

  const headers = new Headers(request.headers);
  // Next.js reads the nonce from here and adds it to its own scripts.
  headers.set('Content-Security-Policy', policy);
  // Always overwritten, so a visitor cannot choose the address their sign-in attempts count against.
  headers.set(CLIENT_ADDRESS_HEADER, address);

  const response = await respond(request, address, () => NextResponse.next({ request: { headers } }));
  response.headers.set('Content-Security-Policy', policy);
  for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value);
  return response;
}

async function respond(request: NextRequest, address: string, proceed: () => NextResponse) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/health/')) return proceed();

  if (!limiter.allow(address, limitFor(pathname, request.method))) {
    return new NextResponse('Too many requests. Wait a minute, then try again.', {
      status: 429,
      headers: { 'Retry-After': '60' },
    });
  }

  const origin = request.headers.get('origin');
  const siteOrigin = new URL(getAuthEnvironment().BETTER_AUTH_URL ?? request.url).origin;
  if (pathname.startsWith('/api/') && request.method !== 'GET' && origin && origin !== siteOrigin) {
    return new NextResponse('Requests from other websites are not accepted.', { status: 403 });
  }

  const isAuthPage = pathname === '/sign-in' || pathname === '/sign-up';
  if (!isProtectedPath(pathname) && !isAuthPage) return proceed();
  const session = await auth.api.getSession({ headers: request.headers });
  if (isAuthPage) return session ? NextResponse.redirect(new URL('/dashboard', request.url)) : proceed();
  if (session) return proceed();
  const signIn = new URL('/sign-in', request.url);
  signIn.searchParams.set('callbackURL', `${pathname}${search}`);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|mediapipe/|.*\\.(?:png|ico|svg|webmanifest)$).*)'],
};
