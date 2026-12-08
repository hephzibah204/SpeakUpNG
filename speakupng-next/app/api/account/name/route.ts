import { NextResponse } from 'next/server';
import { changeAccountName } from '@/lib/account-service';
import { getAuthenticatedAccount } from '@/lib/user-accounts';
import { productionAccountStore } from '@/lib/user-accounts-service';

/** Change the display name on the signed-in account. */
export async function POST(request: Request) {
  try {
    const account = await getAuthenticatedAccount();
    if (!account) {
      return NextResponse.json({ error: 'account_required' }, { status: 401 });
    }
    const { name } = await request.json().catch(() => ({} as any));
    if (name !== null && typeof name !== 'string') {
      return NextResponse.json({ error: 'Enter a valid name.' }, { status: 400 });
    }
    const result = await changeAccountName(productionAccountStore, {
      accountId: account.id,
      name,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    const updated = result.value;
    return NextResponse.json({
      account: { id: updated.id, phone: updated.phone, name: updated.name },
    });
  } catch (error) {
    console.error('Account name update failed:', error);
    return NextResponse.json({ error: 'Could not save your name.' }, { status: 500 });
  }
}
