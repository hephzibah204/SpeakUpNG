import { NextResponse } from 'next/server';
import { earnForScorecardShared } from '@/lib/dosr/hook';
import { validDeviceHash } from '@/lib/polls/vote-logic';

/**
 * Called by ShareScoreCard AFTER a share/download completes.
 * Fires the `scorecard_shared` earn event fire-and-log for
 * fingerprinted users; the response is the same whether or not
 * DOSR credits, and a DOSR failure never surfaces to the sharer.
 */
export async function POST(request: Request) {
  try {
    const { card_id, device_hash } = await request.json();
    const identity = validDeviceHash(device_hash);
    if (!card_id || typeof card_id !== 'string' || !identity) {
      return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
    }
    await earnForScorecardShared(identity, card_id);
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Invalid data' }, { status: 400 });
  }
}
