import { NextResponse } from 'next/server';
import { getDosrBalance } from '@/lib/dosr/client';
import { validDeviceHash } from '@/lib/polls/vote-logic';

/**
 * Balance proxy: the client sends its device fingerprint, the
 * server asks the partner API for that identity's consolidated
 * DOSR balance. Returns { balance: null } whenever there is nothing
 * real to show (not configured, never earned, API unreachable) —
 * the page renders nothing in that case.
 */
export async function POST(request: Request) {
  try {
    const { device_hash } = await request.json();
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
