import { NextResponse } from 'next/server';
import { getUserSession } from '@/lib/user-auth';
import { findAccountById } from '@/lib/user-accounts';

/** The signed-in Evote user account, or { account: null }. */
export async function GET() {
  try {
    const session = await getUserSession();
    if (!session) return NextResponse.json({ account: null });
    const account = await findAccountById(session.sub);
    if (!account) return NextResponse.json({ account: null });
    return NextResponse.json({
      account: { id: account.id, phone: account.phone, name: account.name },
    });
  } catch {
    return NextResponse.json({ account: null });
  }
}
