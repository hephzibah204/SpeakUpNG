import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'My 2027 Ballot — Build & Share Your Lineup | Evote.ng',
  description:
    'See the real INEC 2027 candidates for your state and constituencies, pick your lineup for President, Governor, Senator, House of Reps and State Assembly, and share your ballot card.',
  alternates: { canonical: 'https://evote.ng/my-ballot' },
  openGraph: {
    title: 'My 2027 Ballot — Evote.ng',
    description:
      'The real INEC 2027 candidates for your constituency. Pick your lineup and share your ballot card.',
    url: 'https://evote.ng/my-ballot',
    siteName: 'Evote.ng',
    type: 'website',
  },
};

export default function MyBallotLayout({ children }: { children: React.ReactNode }) {
  return children;
}
