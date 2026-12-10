import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_COOKIE, verifySessionToken } from '@/lib/auth';
import { isAdminGatedPath } from '@/lib/rate-limit';

// Protect the admin UI, admin APIs and admin AI tools (/api/ai/* except
// the public, rate-limited /api/ai/chat — the rest write AI-generated
// content to the database and must never be anonymous). Login + session
// endpoints stay public.
export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const isLoginPage = pathname === '/admin/login';
  const isAuthApi =
    pathname === '/api/admin/login' ||
    pathname === '/api/admin/logout' ||
    pathname === '/api/admin/session';

  if (isLoginPage || isAuthApi) return NextResponse.next();
  if (!isAdminGatedPath(pathname)) return NextResponse.next();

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
  matcher: ['/admin/:path*', '/api/admin/:path*', '/api/ai/:path*'],
};
