import { NextResponse } from 'next/server';
import { getAuthenticatedAccount } from '@/lib/user-accounts';

/**
 * The signed-in Evote user account, or { account: null }.
 * Version-checked: a session invalidated by a password change
 * elsewhere reads as signed out here too.
 */
export async function GET() {
  try {
    const account = await getAuthenticatedAccount();
    if (!account) return NextResponse.json({ account: null });
    return NextResponse.json({
      account: {
        id: account.id,
        phone: account.phone,
        name: account.name,
        created_at: account.createdAt,
      },
    });
  } catch {
    return NextResponse.json({ account: null });
  }
}
