import { NextResponse } from 'next/server';
import {
  createUserSessionToken,
  USER_COOKIE,
  userSessionCookieOptions,
  verifyPassword,
} from '@/lib/user-auth';
import { findAccountByPhone, normalizePhone } from '@/lib/user-accounts';

export async function POST(request: Request) {
  try {
    // Malformed/null/array bodies are 400, never 500.
    if (Number(request.headers.get('content-length') ?? 0) > 64 * 1024) {
      return NextResponse.json({ error: 'Request too large.' }, { status: 413 });
    }
    const body = await request.json().catch(() => null);
    const phone = body && typeof body === 'object' ? body.phone : null;
    const password = body && typeof body === 'object' ? body.password : null;
    if (typeof phone !== 'string' || typeof password !== 'string') {
      return NextResponse.json({ error: 'Invalid phone number or password.' }, { status: 400 });
    }
    const normalized = normalizePhone(phone);
    if (!normalized || typeof password !== 'string') {
      return NextResponse.json({ error: 'Invalid phone number or password.' }, { status: 401 });
    }
    const found = await findAccountByPhone(normalized);
    if (!found || !(await verifyPassword(password, found.passwordHash))) {
      return NextResponse.json({ error: 'Invalid phone number or password.' }, { status: 401 });
    }
    const res = NextResponse.json({
      account: { id: found.id, phone: found.phone, name: found.name },
    });
    res.cookies.set(USER_COOKIE, createUserSessionToken(found), userSessionCookieOptions);
    return res;
  } catch (error) {
    console.error('Account login failed:', error);
    return NextResponse.json({ error: 'Could not sign in.' }, { status: 500 });
  }
}
