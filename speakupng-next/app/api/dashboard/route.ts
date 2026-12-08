import { NextResponse } from 'next/server';
import { accountPhoneLocked } from '@/lib/account-service';
import { buildDashboardData } from '@/lib/dashboard-data';
import { getUnclaimedSummary } from '@/lib/dosr/claims';
import { dosrClaimsStore, listClaimedByAccount } from '@/lib/dosr/claims-store';
import { getDosrBalance, getDosrHistory } from '@/lib/dosr/client';
import { listDeviceVotes } from '@/lib/polls/vote-store';
import { validDeviceHash } from '@/lib/polls/vote-logic';
import { getAuthenticatedAccount } from '@/lib/user-accounts';
import { productionAccountStore } from '@/lib/user-accounts-service';

/**
 * Everything the signed-in /dashboard shows, in one read.
 * Requires a version-checked Evote account (401 otherwise —
 * the page renders the sign-in form). The device hash scopes
 * the unclaimed prizes and the vote history to THIS device,
 * which is how Evote votes and DOSR accruals are tied together.
 * The DOSR balance comes from the partner API exactly as
 * returned (null when there is nothing real to show).
 */
export async function POST(request: Request) {
  try {
    const account = await getAuthenticatedAccount();
    if (!account) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    const body = await request.json().catch(() => ({} as any));
    const deviceHash = validDeviceHash(body?.device_hash);
    const anonId =
      typeof body?.anon_id === 'string' && body.anon_id.length <= 128
        ? body.anon_id
        : null;

    const data = await buildDashboardData(
      {
        loadAccount: async () => account,
        balance: (phone) => getDosrBalance(phone),
        unclaimed: (hash) =>
          hash
            ? getUnclaimedSummary(dosrClaimsStore, hash)
            : Promise.resolve({ events: [], count: 0, totalDosr: 0 }),
        claimedByAccount: (id) => listClaimedByAccount(id),
        partnerHistory: (phone) => getDosrHistory(phone, 50),
        deviceVotes: (hash, anon) => listDeviceVotes(hash, anon),
        phoneLocked: (id) => accountPhoneLocked(productionAccountStore, id),
      },
      { deviceHash, anonId },
    );
    return NextResponse.json(data);
  } catch (error) {
    console.error('Dashboard data failed:', error);
    return NextResponse.json(
      { error: 'Could not load your dashboard. Try again.' },
      { status: 500 },
    );
  }
}
