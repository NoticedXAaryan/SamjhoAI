import { NextResponse, type NextRequest } from 'next/server';
import { auth } from '@/server/auth';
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
  const response = await respond(request);
  for (const [name, value] of Object.entries(securityHeaders)) response.headers.set(name, value);
  return response;
}

async function respond(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/health/')) return NextResponse.next();

  if (!limiter.allow(clientAddress(request.headers), limitFor(pathname, request.method))) {
    return new NextResponse('Too many requests. Wait a minute, then try again.', {
      status: 429,
      headers: { 'Retry-After': '60' },
    });
  }

  const isAuthPage = pathname === '/sign-in' || pathname === '/sign-up';
  if (!isProtectedPath(pathname) && !isAuthPage) return NextResponse.next();
  const session = await auth.api.getSession({ headers: request.headers });
  if (isAuthPage) return session ? NextResponse.redirect(new URL('/dashboard', request.url)) : NextResponse.next();
  if (session) return NextResponse.next();
  const signIn = new URL('/sign-in', request.url);
  signIn.searchParams.set('callbackURL', `${pathname}${search}`);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|mediapipe/|.*\\.(?:png|ico|svg|webmanifest)$).*)'],
};
