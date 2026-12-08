import { NextResponse } from 'next/server';
import { USER_COOKIE, userSessionCookieOptions } from '@/lib/user-auth';

export async function POST() {
  const res = NextResponse.json({ success: true });
  res.cookies.set(USER_COOKIE, '', { ...userSessionCookieOptions, maxAge: 0 });
  return res;
}
