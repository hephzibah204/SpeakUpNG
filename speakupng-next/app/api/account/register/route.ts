import { NextResponse } from 'next/server';
import {
  createUserSessionToken,
  hashPassword,
  USER_COOKIE,
  userSessionCookieOptions,
} from '@/lib/user-auth';
import { createAccount, findAccountByPhone, normalizePhone } from '@/lib/user-accounts';

/**
 * Create an Evote user account: phone number (the DOSR identity)
 * + password, optional name. Evote had no user accounts before
 * the DOSR claim model; there is no phone-verification system in
 * the app, so the number captured here is the identity a claim
 * credits.
 */
export async function POST(request: Request) {
  try {
    const { phone, password, name } = await request.json();
    const normalized = normalizePhone(phone);
    if (!normalized) {
      return NextResponse.json(
        { error: 'Enter a valid phone number.' },
        { status: 400 },
      );
    }
    if (typeof password !== 'string' || password.length < 6) {
      return NextResponse.json(
        { error: 'Password must be at least 6 characters.' },
        { status: 400 },
      );
    }
    if (await findAccountByPhone(normalized)) {
      return NextResponse.json(
        { error: 'An account with this phone number already exists. Sign in instead.' },
        { status: 409 },
      );
    }
    const account = await createAccount({
      phone: normalized,
      name: typeof name === 'string' ? name : null,
      passwordHash: await hashPassword(password),
    });
    const res = NextResponse.json({
      account: { id: account.id, phone: account.phone, name: account.name },
    });
    res.cookies.set(USER_COOKIE, createUserSessionToken(account), userSessionCookieOptions);
    return res;
  } catch (error) {
    console.error('Account register failed:', error);
    return NextResponse.json({ error: 'Could not create the account.' }, { status: 500 });
  }
}
