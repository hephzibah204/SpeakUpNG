import { NextResponse } from 'next/server';
import { accrueForScorecardShared } from '@/lib/dosr/hook';
import { validDeviceHash } from '@/lib/polls/vote-logic';

/**
 * Called by ShareScoreCard AFTER a share/download completes.
 * Under the claim model this ACCRUES a `scorecard_share` DOSR
 * pending claim (1 DOSR) on the sharer's device — nothing is
 * credited until a user with an Evote account claims it. The
 * response is the same whether or not the accrual writes, and a
 * failure never surfaces to the sharer.
 */
export async function POST(request: Request) {
  try {
    const { card_id, device_hash } = await request.json();
    const identity = validDeviceHash(device_hash);
    if (!card_id || typeof card_id !== 'string' || !identity) {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }
    await accrueForScorecardShared(identity, card_id);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
  }
}
