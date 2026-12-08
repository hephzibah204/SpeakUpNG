import { NextResponse } from 'next/server';
import { changeAccountPhone } from '@/lib/account-service';
import {
  createUserSessionToken,
  USER_COOKIE,
  userSessionCookieOptions,
} from '@/lib/user-auth';
import { getAuthenticatedAccount, normalizePhone } from '@/lib/user-accounts';
import { productionAccountStore } from '@/lib/user-accounts-service';

/**
 * Add or change the phone number on the signed-in account.
 *
 * DOSR RULE: the phone number is the DOSR identity. Once the
 * account has claimed DOSR, the partner API has bound this
 * account to this number, and the number can no longer be
 * changed here (changeAccountPhone enforces it). An account
 * that has never claimed may change freely, as long as the new
 * number is not another account's.
 */
export async function POST(request: Request) {
  try {
    const account = await getAuthenticatedAccount();
    if (!account) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    const { phone } = await request.json().catch(() => ({} as any));
    const normalized = normalizePhone(phone);
    if (!normalized) {
      return NextResponse.json({ error: 'Enter a valid phone number.' }, { status: 400 });
    }
    const result = await changeAccountPhone(productionAccountStore, {
      accountId: account.id,
      newPhone: normalized,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const updated = result.value;
    const res = NextResponse.json({
      account: { id: updated.id, phone: updated.phone, name: updated.name },
    });
    res.cookies.set(
      USER_COOKIE,
      createUserSessionToken(updated),
      userSessionCookieOptions,
    );
    return res;
  } catch (error) {
    console.error('Account phone update failed:', error);
    return NextResponse.json({ error: 'Could not save the phone number.' }, { status: 500 });
  }
}
