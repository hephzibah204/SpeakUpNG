import { NextResponse } from 'next/server';
import { claimAccrualsForAccount } from '@/lib/dosr/claim-service';
import { getDosrBalance, verifyDosrClaimCode } from '@/lib/dosr/client';
import { validDeviceHash } from '@/lib/polls/vote-logic';
import { getAuthenticatedAccount, markPhoneVerified } from '@/lib/user-accounts';

/**
 * Claim this device's accrued DOSR for the signed-in account.
 * Requires an Evote account (version-checked session); the
 * credit goes to the account's phone number (the DOSR
 * identity). Each accrued event is credited exactly once (see
 * lib/dosr/claims.ts); events whose earn fails stay unclaimed
 * and can be claimed again later.
 */
export async function POST(request: Request) {
  try {
    const account = await getAuthenticatedAccount();
    if (!account) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    if (!account.phone) {
      return NextResponse.json({ error: 'phone_required' }, { status: 400 });
    }
    const { device_hash, verification_code } = await request.json();
    // Phone proof first: an account that has not proven it owns its
    // number must present the one-time code sent to that number.
    // Without this, registering with someone else's number would let
    // an account claim DOSR into — and bind itself to — their identity.
    if (!account.phoneVerifiedAt) {
      const code = typeof verification_code === 'string' ? verification_code.trim() : '';
      if (!/^\d{6}$/.test(code)) {
        return NextResponse.json(
          { error: 'phone_verification_required', message: 'Enter the 6-digit code sent to your phone number to claim.' },
          { status: 403 },
        );
      }
      const proof = await verifyDosrClaimCode(account.phone, account.id, code);
      if (!proof.ok) {
        return NextResponse.json(
          { error: proof.code || 'verification_failed', message: proof.message || 'That code did not work. Check it and try again.' },
          { status: proof.status === 429 ? 429 : 403 },
        );
      }
      await markPhoneVerified(account.id);
    }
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
