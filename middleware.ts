import { NextResponse, type NextRequest } from 'next/server';

/**
 * When the site has an https address (NEXT_PUBLIC_HTTPS_ORIGIN, set at build time), visitors who
 * open the plain http one are sent there: browsers only allow location (needed by delivery
 * partners) and other device features on https. Requests that came through the https front door
 * carry X-Forwarded-Proto: https and pass straight through.
 */
const HTTPS_ORIGIN = process.env.NEXT_PUBLIC_HTTPS_ORIGIN?.replace(/\/$/, '');

export function middleware(req: NextRequest) {
  if (!HTTPS_ORIGIN || req.headers.get('x-forwarded-proto') === 'https') return NextResponse.next();
  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, HTTPS_ORIGIN);
  return NextResponse.redirect(url, 308);
}

export const config = {
  // Pages only: not the API proxy, build files or images.
  matcher: ['/((?!api/|_next/|images/|favicon|robots.txt|sitemap).*)'],
};
