'use client';

import React from 'react';

export interface PartyFlagProps {
  party?: string;
  partyCode?: string;
  className?: string;
  showCode?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

/** Normalize party codes and full party names */
export function normalizeParty(partyInput?: string, partyCodeInput?: string): string {
  const code = (partyCodeInput || '').trim().toUpperCase();
  if (code) {
    if (code.includes('APC')) return 'APC';
    if (code.includes('PDP')) return 'PDP';
    if (code.includes('ZLP')) return 'ZLP';
    if (code.includes('LP')) return 'LP';
    if (code.includes('NNPP')) return 'NNPP';
    if (code.includes('ADC')) return 'ADC';
    if (code.includes('SDP')) return 'SDP';
    if (code.includes('APGA')) return 'APGA';
    if (code.includes('AAC')) return 'AAC';
    if (code.includes('PRP')) return 'PRP';
    if (code.includes('YPP')) return 'YPP';
    if (code.includes('NDC')) return 'NDC';
    if (code.includes('APM')) return 'APM';
    if (code.includes('YP')) return 'YP';
    if (code.includes('ACC')) return 'ACC';
    if (code.includes('NRM')) return 'NRM';
    if (code.includes('NDP')) return 'NDP';
    if (code.includes('DLA')) return 'DLA';
    if (code.includes('APP')) return 'APP';
    if (code.includes('ADP')) return 'ADP';
    if (code.includes('AA')) return 'AA';
    if (code.includes('BP')) return 'BP';
    return code;
  }

  const p = (partyInput || '').toLowerCase();
  if (p.includes('all progressives congress') || p.includes('apc')) return 'APC';
  if (p.includes('peoples democratic') || p.includes('pdp')) return 'PDP';
  if (p.includes('zenith labour')) return 'ZLP';
  if (p.includes('labour party') || p.includes('lp')) return 'LP';
  if (p.includes('new nigeria') || p.includes('nnpp')) return 'NNPP';
  if (p.includes('african democratic') || p.includes('adc')) return 'ADC';
  if (p.includes('social democratic') || p.includes('sdp')) return 'SDP';
  if (p.includes('all progressives grand') || p.includes('apga')) return 'APGA';
  if (p.includes('african action') || p.includes('aac')) return 'AAC';
  if (p.includes('peoples redemption') || p.includes('prp')) return 'PRP';
  if (p.includes('young progressives') || p.includes('ypp')) return 'YPP';
  if (p.includes('nigeria democratic') || p.includes('ndc')) return 'NDC';
  if (p.includes('allied peoples') || p.includes('apm')) return 'APM';
  if (p.includes('youth party') || p.includes('yp')) return 'YP';
  if (p.includes('accord')) return 'ACC';
  if (p.includes('action alliance')) return 'AA';
  if (p.includes('action democratic')) return 'ADP';
  if (p.includes('action peoples')) return 'APP';
  if (p.includes('boot party')) return 'BP';
  if (p.includes('democratic leadership')) return 'DLA';
  if (p.includes('national democratic party')) return 'NDP';
  if (p.includes('national rescue')) return 'NRM';
  return 'OTHER';
}

/** Get official primary color for party */
export function getPartyColorHex(party?: string, partyCode?: string): string {
  const code = normalizeParty(party, partyCode);
  switch (code) {
    case 'APC': return '#008751'; // Green & Sky Blue
    case 'PDP': return '#008751'; // Green & Red
    case 'LP': return '#f39c12';  // Orange / Yellow
    case 'NNPP': return '#c0392b'; // Red
    case 'ADC': return '#e67e22'; // Orange
    case 'SDP': return '#27ae60'; // Forest Green
    case 'APGA': return '#f1c40f'; // Gold / Green
    case 'AAC': return '#e65100'; // Orange / Black
    case 'PRP': return '#b71540'; // Crimson
    case 'YPP': return '#16a085'; // Teal
    case 'NDC': return '#6c5ce7'; // Purple
    case 'APM': return '#2980b9'; // Blue
    case 'YP': return '#0c2461';  // Navy
    default: return '#008751';
  }
}

/**
 * Party logos: the files in PARTY_LOGOS are the parties' real logos,
 * downloaded 2026-12-01 from INEC's own political parties page
 * (inecnigeria.org/parties), which hosts each registered party's logo.
 * They are stored locally under public/images/parties/<CODE>.<ext>.
 *
 * History: an earlier version hand-drew simplified broom / umbrella /
 * family / basket / handshake / horse symbols and labelled them
 * "Authentic" and "official". They were not the real logos, so they
 * were removed. Never redraw a logo and call it official.
 *
 * Accord (A) has no logo file on INEC's page, so it — and any unknown
 * party — falls back to the party-colours stripe badge, which is
 * labelled as colours, not a logo.
 */
const PARTY_LOGOS: Record<string, string> = {
  AA: '/images/parties/AA.jpg',
  AAC: '/images/parties/AAC.jpg',
  ADC: '/images/parties/ADC.jpg',
  ADP: '/images/parties/ADP.png',
  APC: '/images/parties/APC.jpg',
  APGA: '/images/parties/APGA.jpg',
  APM: '/images/parties/APM.jpg',
  APP: '/images/parties/APP.png',
  BP: '/images/parties/BP.jpg',
  DLA: '/images/parties/DLA.jpg',
  LP: '/images/parties/LP.jpg',
  NDC: '/images/parties/NDC.jpg',
  NDP: '/images/parties/NDP.jpg',
  NNPP: '/images/parties/NNPP.jpg',
  NRM: '/images/parties/NRM.png',
  PDP: '/images/parties/PDP.png',
  PRP: '/images/parties/PRP.png',
  SDP: '/images/parties/SDP.png',
  YP: '/images/parties/YP.png',
  YPP: '/images/parties/YPP.jpg',
  ZLP: '/images/parties/ZLP.jpg',
};

export function getPartyLogoSrc(party?: string, partyCode?: string): string | null {
  const code = normalizeParty(party, partyCode);
  return PARTY_LOGOS[code] || null;
}
const PARTY_STRIPES: Record<string, string[]> = {
  APC: ['#008751', '#ffffff', '#0077c8'],
  PDP: ['#008751', '#ffffff', '#d63031'],
  LP: ['#e30613', '#ffffff', '#008751'],
  NNPP: ['#c0392b', '#ffffff', '#1e3799'],
  ADC: ['#008751', '#ffffff', '#008751'],
  SDP: ['#008751', '#ffffff', '#008751'],
  APGA: ['#008751', '#f1c40f', '#008751'],
  AAC: ['#e65100', '#111111', '#e65100'],
  PRP: ['#b71540', '#b71540', '#b71540'],
  YPP: ['#1e824c', '#f1c40f', '#1e824c'],
  NDC: ['#1e3799', '#ffffff', '#d63031'],
  APM: ['#008751', '#ffffff', '#2980b9'],
  YP: ['#0c2461', '#008751', '#0c2461'],
  AA: ['#008751', '#ffffff', '#f1c40f'],
  ADP: ['#d63031', '#ffffff', '#008751'],
  APP: ['#2980b9', '#ffffff', '#d63031'],
  BP: ['#6c5ce7', '#ffffff', '#6c5ce7'],
  DLA: ['#0a3d62', '#ffffff', '#e67e22'],
  NDP: ['#574b90', '#ffffff', '#574b90'],
  NRM: ['#16a085', '#ffffff', '#16a085'],
  ZLP: ['#f39c12', '#ffffff', '#008751'],
};

export function PartyFlagSvg({ partyCode, className = 'w-6 h-4' }: { partyCode: string; className?: string }) {
  const code = partyCode.toUpperCase();
  const logo = PARTY_LOGOS[code];
  if (logo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logo}
        alt={`${code} party logo`}
        className={`${className} rounded-sm overflow-hidden border border-white/20 shadow-sm flex-shrink-0 object-contain bg-white`}
        loading="lazy"
      />
    );
  }
  const stripes = PARTY_STRIPES[code] || ['#008751', '#ffffff', '#008751'];
  const w = 36 / stripes.length;
  return (
    <svg viewBox="0 0 36 24" className={`${className} rounded-sm overflow-hidden border border-white/20 shadow-sm flex-shrink-0`} role="img" aria-label={`${code} party colours (not the official logo)`}>
      {stripes.map((fill, i) => (
        <rect key={i} x={i * w} width={w} height="24" fill={fill} />
      ))}
    </svg>
  );
}

/**
 * Party Flag Badge component
 * Renders the official flag alongside the party acronym in a clean, high-contrast pill
 */
export default function PartyFlag({
  party,
  partyCode,
  className = '',
  showCode = true,
  size = 'md',
}: PartyFlagProps) {
  const code = normalizeParty(party, partyCode);
  const color = getPartyColorHex(party, partyCode);

  const flagSizes = {
    sm: 'w-5 h-3.5',
    md: 'w-6 h-4',
    lg: 'w-8 h-5',
  };

  const pillPaddings = {
    sm: 'px-1.5 py-0.5 text-[9px] gap-1',
    md: 'px-2 py-0.5 text-[10px] gap-1.5',
    lg: 'px-2.5 py-1 text-xs gap-2',
  };

  return (
    <div
      className={`inline-flex items-center rounded-md bg-[#141714] border border-[#2c312a] font-extrabold uppercase tracking-wider text-white shadow-sm transition-transform hover:scale-105 ${pillPaddings[size]} ${className}`}
      style={{ borderLeftColor: color, borderLeftWidth: '3px' }}
      title={`${party || code} (${code})`}
    >
      <PartyFlagSvg partyCode={code} className={flagSizes[size]} />
      {showCode && (
        <span className="font-display font-black text-zinc-200">
          {code}
        </span>
      )}
    </div>
  );
}
