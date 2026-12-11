import { NextResponse } from 'next/server';
import { getDosrBalance } from '@/lib/dosr/client';
import { validDeviceHash } from '@/lib/polls/vote-logic';
import { getAuthenticatedAccount } from '@/lib/user-accounts';

/**
 * Balance proxy. For a signed-in account the identity is the
 * account's phone number (the DOSR identity claims credit),
 * read from the account record — so a phone change or a
 * password-change session invalidation is honoured here too.
 * For an anonymous visitor the client sends its device
 * fingerprint — the pre-claim-model identity, under which any
 * DOSR credited directly before the claim model stays credited.
 * Returns { balance: null } whenever there is nothing real to
 * show (not configured, never earned, API unreachable) — the
 * page renders nothing in that case.
 */
export async function POST(request: Request) {
  try {
    const account = await getAuthenticatedAccount();
    if (account?.phone && account.phoneVerifiedAt) {
      const balance = await getDosrBalance(account.phone);
      return NextResponse.json({ balance });
    }
    const { device_hash } = await request.json().catch(() => ({}));
    const identity = validDeviceHash(device_hash);
    if (!identity) {
      return NextResponse.json({ balance: null });
    }
    const balance = await getDosrBalance(identity);
    return NextResponse.json({ balance });
  } catch {
    return NextResponse.json({ balance: null });
  }
}
