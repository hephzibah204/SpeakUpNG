import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/auth';
import { requiresAdminAuth } from '@/lib/rate-limit';

// Default-deny write gate (Loop 18 P0). The admin UI, admin APIs and
// admin AI tools need the admin session on every method; every other
// API write (POST/PUT/PATCH/DELETE) needs it too, except the genuine
// public submissions listed in lib/rate-limit.ts (citizen reports,
// votes, ratings, account/DOSR self-service — each handler still runs
// its own validation and device/account checks). Public reads and the
// login/session endpoints stay open. Before this, manifesto, blog,
// coalition, political-event, project and fact-check-verdict writes
// were anonymous.
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (!requiresAdminAuth(pathname, request.method)) return NextResponse.next();

  const token = request.cookies.get(ADMIN_COOKIE)?.value;
  const session = await verifySessionToken(token);

  if (session) return NextResponse.next();

  // Unauthenticated: APIs get 401 JSON, pages redirect to login.
  if (pathname.startsWith('/api/')) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  const loginUrl = new URL('/admin/login', request.url);
  loginUrl.searchParams.set('next', pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ['/admin/:path*', '/api/:path*'],
};
