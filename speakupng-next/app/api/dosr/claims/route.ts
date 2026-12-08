import { NextResponse } from 'next/server';
import { getUnclaimedSummary } from '@/lib/dosr/claims';
import { dosrClaimsStore } from '@/lib/dosr/claims-store';
import { validDeviceHash } from '@/lib/polls/vote-logic';
import { getAuthenticatedAccount } from '@/lib/user-accounts';

/**
 * The unclaimed DOSR accrued on THIS device, plus whether the
 * visitor is signed in (and with what phone) — everything the
 * /polls claim panel needs. Returns zeroes whenever there is
 * nothing real to show.
 */
export async function POST(request: Request) {
  try {
    const { device_hash } = await request.json();
    const deviceHash = validDeviceHash(device_hash);
    const signedIn = await getAuthenticatedAccount();
    const account = signedIn ? { id: signedIn.id, phone: signedIn.phone } : null;
    if (!deviceHash) {
      return NextResponse.json({ unclaimed_total: 0, unclaimed_count: 0, events: [], account });
    }
    const summary = await getUnclaimedSummary(dosrClaimsStore, deviceHash);
    return NextResponse.json({
      unclaimed_total: summary.totalDosr,
      unclaimed_count: summary.count,
      events: summary.events.map((e) => ({
        event_type: e.eventType,
        ref_id: e.refId,
        amount_dosr: e.amountDosr,
      })),
      account,
    });
  } catch {
    return NextResponse.json({ unclaimed_total: 0, unclaimed_count: 0, events: [], account: null });
  }
}
