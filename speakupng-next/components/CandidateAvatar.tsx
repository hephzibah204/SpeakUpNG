'use client';

import React, { useState } from 'react';
import { getCandidatePhoto, getFallbackAvatar } from '@/lib/candidate-portraits';

interface CandidateAvatarProps {
  name: string;
  party?: string;
  partyCode?: string;
  photoUrl?: string | null;
  className?: string;
}

/**
 * Candidate photo with the honest fallback: the verified portrait when one
 * exists, otherwise the party-coloured initials avatar. Shared by the
 * homepage presidential grid and anywhere a server-rendered page needs a
 * candidate photo (the onError swap needs a client component).
 */
export function CandidateAvatar({
  name,
  party,
  partyCode,
  photoUrl,
  className = 'w-12 h-12',
}: CandidateAvatarProps) {
  const initial = getCandidatePhoto(name, photoUrl, party, partyCode);
  const [src, setSrc] = useState(initial);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={name}
      loading="lazy"
      className={`${className} rounded-full object-cover flex-shrink-0 bg-paper-3 border border-rule`}
      onError={() => {
        const fallback = getFallbackAvatar(name, party, partyCode);
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
}
