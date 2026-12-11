import { NextResponse } from 'next/server';
import { requestDosrClaimCode } from '@/lib/dosr/client';
import { getAuthenticatedAccount } from '@/lib/user-accounts';

/** Send the one-time ownership code to the signed-in account's phone.
 * Claiming DOSR credits that number, so the account must first prove
 * the number is theirs — registering with someone else's number must
 * never let an account claim or read that person's DOSR. */
export async function POST() {
  const account = await getAuthenticatedAccount();
  if (!account) return NextResponse.json({ error: 'account_required' }, { status: 401 });
  if (!account.phone) return NextResponse.json({ error: 'phone_required' }, { status: 400 });
  if (account.phoneVerifiedAt) return NextResponse.json({ success: true, already_verified: true });
  const outcome = await requestDosrClaimCode(account.phone, account.id);
  if (!outcome.ok) {
    return NextResponse.json(
      { error: outcome.message || 'Could not send the code. Please try again.' },
      { status: outcome.status === 429 ? 429 : 502 },
    );
  }
  return NextResponse.json({ success: true });
}
