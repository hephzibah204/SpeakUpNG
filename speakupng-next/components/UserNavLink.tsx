'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

/**
 * Account entry in the site nav: "Dashboard" when the visitor
 * has a signed-in Evote account, "Sign in" (to the dashboard,
 * which shows the auth form) when they don't. Renders nothing
 * until the session check answers, so it never flashes the
 * wrong state.
 */
export function UserNavLink({ variant }: { variant: 'desktop' | 'mobile' }) {
  const pathname = usePathname();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/account/me')
      .then(res => res.json())
      .then(data => {
        if (!cancelled) setSignedIn(Boolean(data.account));
      })
      .catch(() => {
        if (!cancelled) setSignedIn(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  if (signedIn === null) return null;

  if (variant === 'mobile') {
    return (
      <Link
        href="/dashboard"
        className="flex items-center justify-center gap-2 w-full py-2.5 rounded border border-rule text-ink font-semibold text-xs transition-colors hover:bg-paper-3"
      >
        {signedIn ? 'Your dashboard' : 'Sign in / Create account'}
      </Link>
    );
  }

  return (
    <Link
      href="/dashboard"
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold border border-rule text-ink hover:bg-paper-2 transition-colors"
    >
      {signedIn ? 'Dashboard' : 'Sign in'}
    </Link>
  );
}
