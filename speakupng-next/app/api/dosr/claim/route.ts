import { NextResponse } from 'next/server';
import { claimAccrualsForAccount } from '@/lib/dosr/claim-service';
import { getDosrBalance } from '@/lib/dosr/client';
import { validDeviceHash } from '@/lib/polls/vote-logic';
import { getUserSession } from '@/lib/user-auth';
import { findAccountById } from '@/lib/user-accounts';

/**
 * Claim this device's accrued DOSR for the signed-in account.
 * Requires an Evote account; the credit goes to the account's
 * phone number (the DOSR identity). Each accrued event is
 * credited exactly once (see lib/dosr/claims.ts); events whose
 * earn fails stay unclaimed and can be claimed again later.
 */
export async function POST(request: Request) {
  try {
    const session = await getUserSession();
    if (!session) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    const account = await findAccountById(session.sub);
    if (!account) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    if (!account.phone) {
      return NextResponse.json({ error: 'phone_required' }, { status: 400 });
    }
    const { device_hash } = await request.json();
    const deviceHash = validDeviceHash(device_hash);
    if (!deviceHash) {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }

    const result = await claimAccrualsForAccount({
      deviceHash,
      accountId: account.id,
      phone: account.phone,
    });
    const balance = await getDosrBalance(account.phone);
    return NextResponse.json({
      claimed_dosr: result.claimedDosr,
      claimed_count: result.claimedCount,
      remaining_dosr: result.remainingDosr,
      remaining_count: result.remainingCount,
      failures: result.failures,
      balance,
    });
  } catch (error) {
    console.error('DOSR claim failed:', error);
    return NextResponse.json({ error: 'Claim failed. Your DOSR is still saved on this device.' }, { status: 500 });
  }
}
