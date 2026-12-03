'use client';

import React, { forwardRef } from 'react';
import { getCandidatePhoto, getFallbackAvatar } from '@/lib/candidate-portraits';
import { PartyFlagSvg } from '@/components/PartyFlag';

export interface BallotCandidate {
  candidate_name: string;
  running_mate?: string | null;
  party: string;
  party_code: string;
  photo_url?: string | null;
}

export interface BallotPick {
  office: string;
  area?: string | null;
  candidate: BallotCandidate;
}

interface BallotCardProps {
  state: string;
  senateDistrict?: string;
  repsConstituency?: string;
  assemblyConstituency?: string;
  picks: BallotPick[];
}

function PickPhoto({ candidate }: { candidate: BallotCandidate }) {
  const src = getCandidatePhoto(candidate.candidate_name, candidate.photo_url, candidate.party, candidate.party_code);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={candidate.candidate_name}
      crossOrigin="anonymous"
      className="w-14 h-14 rounded-full object-cover border-2 border-white/40 flex-shrink-0 bg-white/10"
      onError={(e) => {
        e.currentTarget.src = getFallbackAvatar(candidate.candidate_name, candidate.party, candidate.party_code);
      }}
    />
  );
}

/**
 * The shareable "My 2027 Ballot" card. Rendered at 540px wide and captured
 * at pixelRatio 2 (1080px) by lib/share-image.ts.
 */
export const BallotCard = forwardRef<HTMLDivElement, BallotCardProps>(function BallotCard(
  { state, senateDistrict, repsConstituency, assemblyConstituency, picks },
  ref
) {
  const areas = [senateDistrict, repsConstituency, assemblyConstituency].filter(Boolean);
  return (
    <div
      ref={ref}
      style={{
        width: 540,
        background: 'linear-gradient(160deg, #0B5D43 0%, #06392a 55%, #04231a 100%)',
        fontFamily: "'Inter', -apple-system, 'Segoe UI', Roboto, sans-serif",
      }}
      className="rounded-[28px] overflow-hidden text-white shadow-2xl"
    >
      {/* Header */}
      <div className="px-7 pt-7 pb-5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-extrabold tracking-[0.3em] text-emerald-200/90">EVOTE.NG</span>
          <span className="flex rounded-sm overflow-hidden border border-white/30">
            <span style={{ background: '#008751' }} className="block w-3.5 h-4" />
            <span className="block w-3.5 h-4 bg-white" />
            <span style={{ background: '#008751' }} className="block w-3.5 h-4" />
          </span>
        </div>
        <h2 className="text-[34px] leading-tight font-black mt-3 tracking-tight">MY 2027 BALLOT</h2>
        <p className="text-emerald-100/90 text-[13px] font-semibold mt-1">
          {state} State{areas.length > 0 && <span className="text-emerald-200/70 font-medium"> — {areas.join(' • ')}</span>}
        </p>
        <p className="text-emerald-200/60 text-[11px] font-medium mt-1.5">
          Presidential &amp; National Assembly: 16 Jan 2027 · Governorship &amp; State Assembly: 6 Feb 2027
        </p>
      </div>

      <div className="mx-7 border-t border-white/15" />

      {/* Picks */}
      <div className="px-7 py-5 flex flex-col gap-4">
        {picks.map((pick) => (
          <div key={pick.office} className="flex items-center gap-4">
            <PickPhoto candidate={pick.candidate} />
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-extrabold tracking-[0.18em] text-emerald-300 uppercase">
                {pick.office}
                {pick.area ? <span className="text-emerald-200/60 normal-case tracking-normal font-semibold"> — {pick.area}</span> : null}
              </p>
              <p className="text-[19px] font-extrabold leading-snug truncate">{pick.candidate.candidate_name}</p>
              {pick.candidate.running_mate && (
                <p className="text-[12px] text-emerald-100/70 font-medium truncate">with {pick.candidate.running_mate}</p>
              )}
            </div>
            <div className="flex flex-col items-end gap-1 flex-shrink-0">
              <PartyFlagSvg partyCode={pick.candidate.party_code} className="w-9 h-6" />
              <span className="text-[11px] font-extrabold tracking-wider">{pick.candidate.party_code}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Footer */}
      <div className="px-7 pb-7">
        <div className="rounded-2xl bg-white/10 border border-white/15 px-5 py-4 text-center">
          <p className="text-[15px] font-extrabold">This is my lineup. What&apos;s yours?</p>
          <p className="text-[12px] text-emerald-100/80 font-semibold mt-0.5">Build your ballot at evote.ng/my-ballot</p>
        </div>
        <p className="text-center text-[10px] text-emerald-200/50 font-medium mt-3">
          Candidates from INEC&apos;s official 2027 final lists · Evote.ng is independent and non-partisan
        </p>
      </div>
    </div>
  );
});
