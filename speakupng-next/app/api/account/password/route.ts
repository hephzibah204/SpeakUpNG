import { NextResponse } from 'next/server';
import { changeAccountPassword } from '@/lib/account-service';
import {
  createUserSessionToken,
  USER_COOKIE,
  userSessionCookieOptions,
} from '@/lib/user-auth';
import { getAuthenticatedAccount } from '@/lib/user-accounts';
import { productionAccountStore } from '@/lib/user-accounts-service';

/**
 * Change the signed-in account's password. Requires the current
 * password. The change bumps the account's session version, so
 * every OTHER session is signed out; this session is re-issued
 * at the new version and stays signed in.
 */
export async function POST(request: Request) {
  try {
    const account = await getAuthenticatedAccount();
    if (!account) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    const { current_password, new_password } = await request
      .json()
      .catch(() => ({} as any));
    if (typeof current_password !== 'string' || typeof new_password !== 'string') {
      return NextResponse.json(
        { error: 'Enter your current and new passwords.' },
        { status: 400 },
      );
    }
    const result = await changeAccountPassword(productionAccountStore, {
      accountId: account.id,
      currentPassword: current_password,
      newPassword: new_password,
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
    console.error('Account password change failed:', error);
    return NextResponse.json(
      { error: 'Could not change your password.' },
      { status: 500 },
    );
  }
}
