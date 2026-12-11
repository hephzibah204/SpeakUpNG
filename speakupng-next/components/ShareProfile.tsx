'use client';

import { useEffect, useState } from 'react';

/**
 * Share a candidate profile. Native share sheet where the device has
 * one (most phones), with WhatsApp / X / copy-link always available.
 * The URL shared is the canonical profile URL, never a query variant.
 */
export function ShareProfile({
  candidateName,
  seat,
  partyCode,
  url,
}: {
  candidateName: string;
  seat: string;
  partyCode: string;
  url: string;
}) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const [canNativeShare, setCanNativeShare] = useState(false);
  useEffect(() => {
    setCanNativeShare(typeof navigator !== 'undefined' && !!navigator.share);
  }, []);
  // Honest for every profile: the INEC record always exists; a verified
  // biography / party platform do not, so they are never promised here.
  const text = `${candidateName} (${partyCode}) is contesting ${seat} in the 2027 elections. See the INEC record on Evote: ${url}`;

  const nativeShare = async () => {
    try {
      await navigator.share({ title: `${candidateName} — ${seat}`, text, url });
    } catch {
      // Visitor closed the share sheet — nothing to recover.
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setCopyFailed(false);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked (insecure context / permission): say so plainly;
      // the WhatsApp and X links beside this button still carry the URL.
      setCopyFailed(true);
      setTimeout(() => setCopyFailed(false), 2500);
    }
  };

  const btn =
    'inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rule bg-paper-2 text-sm font-bold hover:border-accent transition-colors';

  return (
    <div className="flex flex-wrap items-center gap-2 mt-6" aria-label={`Share ${candidateName}'s profile`}>
      <span className="text-sm font-bold text-muted mr-1">Share this profile</span>
      {canNativeShare && (
        <button type="button" onClick={nativeShare} className={btn}>
          Share…
        </button>
      )}
      <a
        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={btn}
      >
        WhatsApp
      </a>
      <a
        href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={btn}
      >
        Post on X
      </a>
      <button type="button" onClick={copyLink} className={btn} aria-live="polite">
        {copied ? 'Link copied' : copyFailed ? 'Copy failed — use WhatsApp/X' : 'Copy link'}
      </button>
    </div>
  );
}
