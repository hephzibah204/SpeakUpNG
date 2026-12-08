'use client';

import React, { useRef, useState } from 'react';
import { downloadNodeAsPng, shareNodeAsImage } from '@/lib/share-image';
import { getDeviceFingerprint } from '@/lib/device-fingerprint';

/**
 * Fire-and-forget DOSR accrual notification, sent only after a
 * share or download has completed. Under the claim model this
 * accrues a 1 DOSR pending claim on the sharer's device; the
 * DOSR is credited only when an Evote account claims it.
 * Best-effort: any failure (no device fingerprint, accrual
 * store down) is silently ignored and never affects the share.
 */
async function notifyScorecardShared(cardId: string): Promise<void> {
  try {
    const deviceHash = await getDeviceFingerprint();
    if (!/^[0-9a-f]{64}$/i.test(deviceHash)) return;
    await fetch('/api/dosr/scorecard-shared', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ card_id: cardId, device_hash: deviceHash }),
    });
  } catch {
    // ignore — sharing already succeeded
  }
}

export interface ScoreCardOfficial {
  full_name: string;
  role?: string | null;
  state?: string | null;
  photo_url?: string | null;
  rating_avg?: number | null;
  rating_count?: number | null;
}

function verdictFor(avg: number, count: number): string {
  if (!count) return 'Not yet rated — be the first to rate';
  if (avg >= 4) return 'Strong citizen approval';
  if (avg >= 3) return 'Mixed citizen reviews';
  if (avg >= 2) return 'Citizens say: underperforming';
  return 'Citizens say: failing';
}

function starsFor(avg: number): { filled: boolean }[] {
  const rounded = Math.round(avg || 0);
  return Array.from({ length: 5 }, (_, i) => ({ filled: i < rounded }));
}

/**
 * "Share score card" button + the off-screen 1080x1080 card it captures.
 * Dropped into the official profile page beside the rating summary.
 */
export function ShareScoreCard({ official, slug }: { official: ScoreCardOfficial; slug: string }) {
  const cardRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const avg = Number(official.rating_avg || 0);
  const count = Number(official.rating_count || 0);
  const avatar =
    official.photo_url ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(official.full_name)}&size=256&background=0B5D43&color=ffffff&bold=true&format=png`;
  const profilePath = `/official/${slug}`;
  const shareText = `${official.full_name}${official.role ? ` (${official.role})` : ''} scores ${count ? avg.toFixed(1) + '/5' : '—'} from ${count} citizen review${count === 1 ? '' : 's'} on Evote.ng. Rate them yourself: https://www.evote.ng${profilePath}`;

  const handleShare = async () => {
    if (!cardRef.current || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const result = await shareNodeAsImage(cardRef.current, `evote-score-${slug}.png`, shareText);
      if (result === 'downloaded') setNotice('Card downloaded — attach it to your post or WhatsApp status.');
      void notifyScorecardShared(slug);
    } catch {
      try {
        await downloadNodeAsPng(cardRef.current!, `evote-score-${slug}.png`);
        setNotice('Card downloaded — attach it to your post or WhatsApp status.');
        void notifyScorecardShared(slug);
      } catch {
        setNotice('Could not generate the card on this device.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleShare}
        disabled={busy}
        className="w-full mt-2.5 px-5 py-3.5 bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white font-bold rounded-xl transition-all text-sm"
      >
        {busy ? 'Preparing card…' : 'Share Score Card'}
      </button>
      {notice && <p className="text-[11px] text-emerald-300 mt-2 font-medium text-center">{notice}</p>}

      {/* Off-screen capture node (rendered, never displayed) */}
      <div style={{ position: 'fixed', left: -10000, top: 0, pointerEvents: 'none' }} aria-hidden="true">
        <div
          ref={cardRef}
          style={{
            width: 540,
            height: 540,
            background: 'linear-gradient(160deg, #0B5D43 0%, #06392a 55%, #04231a 100%)',
            fontFamily: "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif",
          }}
          className="text-white flex flex-col"
        >
          <div className="px-8 pt-8 flex items-center justify-between">
            <span className="text-[11px] font-extrabold tracking-[0.3em] text-emerald-200/90">EVOTE.NG</span>
            <span className="text-[11px] font-extrabold tracking-[0.22em] text-emerald-200/70">CITIZEN SCORE CARD</span>
          </div>

          <div className="flex-1 flex flex-col items-center justify-center px-8 text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={avatar}
              alt={official.full_name}
              crossOrigin="anonymous"
              className="w-[120px] h-[120px] rounded-full object-cover border-4 border-white/30 bg-white/10"
            />
            <h3 className="text-[30px] font-black leading-tight mt-4">{official.full_name}</h3>
            <p className="text-emerald-100/85 text-[15px] font-semibold mt-1">
              {[official.role, official.state].filter(Boolean).join(' · ')}
            </p>

            <div className="flex items-end gap-2 mt-5">
              <span className="text-[64px] leading-none font-black text-[#ffb020]">
                {count ? avg.toFixed(1) : '—'}
              </span>
              <span className="text-emerald-100/70 font-bold text-lg pb-1.5">/ 5</span>
            </div>
            <div className="flex gap-1 mt-2">
              {starsFor(avg).map((s, i) => (
                <span key={i} className={`text-[22px] ${s.filled && count ? 'text-[#ffb020]' : 'text-white/25'}`}>★</span>
              ))}
            </div>
            <p className="text-[15px] font-bold mt-3">{verdictFor(avg, count)}</p>
            <p className="text-emerald-100/70 text-[13px] font-medium mt-1">
              Based on {count} citizen review{count === 1 ? '' : 's'}
            </p>
          </div>

          <div className="px-8 pb-8">
            <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-3.5 text-center">
              <p className="text-[14px] font-extrabold">
                Agree or disagree? Rate them at <span className="text-emerald-300">evote.ng{profilePath}</span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
