import { NextResponse } from 'next/server';
import {
  createUserSessionToken,
  getUserSession,
  USER_COOKIE,
  userSessionCookieOptions,
} from '@/lib/user-auth';
import {
  findAccountByPhone,
  normalizePhone,
  updateAccountPhone,
} from '@/lib/user-accounts';

/**
 * Add or change the phone number on the signed-in account. A
 * claim needs a phone number (it is the DOSR identity); an
 * account without one must add it here before claiming.
 */
export async function POST(request: Request) {
  try {
    const session = await getUserSession();
    if (!session) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    const { phone } = await request.json();
    const normalized = normalizePhone(phone);
    if (!normalized) {
      return NextResponse.json({ error: 'Enter a valid phone number.' }, { status: 400 });
    }
    const existing = await findAccountByPhone(normalized);
    if (existing && existing.id !== session.sub) {
      return NextResponse.json(
        { error: 'That phone number belongs to another account.' },
        { status: 409 },
      );
    }
    const account = await updateAccountPhone(session.sub, normalized);
    const res = NextResponse.json({
      account: { id: account.id, phone: account.phone, name: account.name },
    });
    res.cookies.set(USER_COOKIE, createUserSessionToken(account), userSessionCookieOptions);
    return res;
  } catch (error) {
    console.error('Account phone update failed:', error);
    return NextResponse.json({ error: 'Could not save the phone number.' }, { status: 500 });
  }
}
