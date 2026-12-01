import { getPartyColorHex } from '@/components/PartyFlag';
import { INEC_2027_PORTRAITS } from '@/lib/inec-2027-portraits';

/**
 * Dictionary of portraits verified by filename-to-person match. Entries whose photo showed a different person, and all stock-model (Unsplash) entries, were removed 2026-12-01 — a wrong face is worse than no face for Nigerian political contenders.
 * Includes presidential nominees, gubernatorial candidates, senatorial leaders,
 * representatives, and prominent grassroots leaders across Nigeria.
 */
/**
 * Legacy portrait dictionary — EMPTIED 2026-12-01.
 *
 * It held 127 Wikimedia URLs (2023-era). A liveness check on 2026-12-01
 * found ALL 127 dead (HTTP 400 on every /thumb/ URL, 404 on the plain
 * originals — the files were renamed or deleted on Commons). Serving them
 * rendered broken images for the best-known candidates, so the whole
 * dictionary was removed rather than repaired entry by entry.
 *
 * Verified portraits now live ONLY in lib/inec-2027-portraits.ts: 30 entries,
 * each person-by-person audited against its Wikipedia source page, each URL
 * liveness-checked (30/30 return 200). Anyone without an entry renders the
 * party-coloured initials fallback. A wrong face is worse than no face.
 */
export const CANDIDATE_PORTRAITS: Record<string, string> = {};

/**
 * Clean and normalize a candidate's name for dictionary lookup
 */
export function normalizeCandidateName(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(dr\.|gov\.|governor|senator|sen\.|barr\.|barrister|prince|pastor|engr\.|rev\.|fr\.|chief|alhaji|haffiz|prof\.|professor|major)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract clean initials from a candidate's name (e.g. "Peter Obi" -> "PO")
 */
export function getInitials(name: string): string {
  const parts = normalizeCandidateName(name).split(' ').filter(Boolean);
  if (parts.length === 0) return 'NG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Generate a clean SVG data URI fallback with candidate initials and official party brand background.
 * Works offline, in sandboxed browsers, and eliminates third-party CDN latency or network blocking.
 */
export function getFallbackAvatar(name: string, party?: string, partyCode?: string): string {
  const hex = getPartyColorHex(party, partyCode).replace('#', '');
  const initials = getInitials(name);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128"><rect width="128" height="128" rx="24" fill="%23${hex}"/><text x="64" y="74" fill="%23ffffff" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif" font-size="44" font-weight="700" text-anchor="middle">${initials}</text></svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function tokenSet(name: string): string {
  return normalizeCandidateName(name).split(' ').filter(Boolean).sort().join(' ');
}

const PORTRAITS_BY_TOKENSET: Record<string, string> = (() => {
  const map: Record<string, string> = {};
  for (const [key, entry] of Object.entries(INEC_2027_PORTRAITS)) {
    map[tokenSet(key)] = entry.photo;
  }
  return map;
})();

/**
 * Resolve candidate photo URL.
 *
 * Matching rule (Abiodun's standing rule for this project — a wrong face
 * is worse than no face): a stored portrait is used only when the full
 * name matches exactly, or matches as a complete token set in any order
 * (INEC prints surname first; Wikipedia uses natural order). There is
 * NO substring, partial-name or fuzzy matching: the substring fallback
 * that used to sit here was removed 2026-12-01 after the picture audit
 * found 26 candidates borrowing photos through it.
 */
export function getCandidatePhoto(
  name: string,
  explicitPhoto?: string | null,
  party?: string,
  partyCode?: string
): string {
  if (explicitPhoto && explicitPhoto.trim().length > 0) {
    return explicitPhoto;
  }

  const normalized = normalizeCandidateName(name);

  const inec = INEC_2027_PORTRAITS[normalized];
  if (inec) {
    return inec.photo;
  }

  const byTokens = PORTRAITS_BY_TOKENSET[tokenSet(name)];
  if (byTokens) {
    return byTokens;
  }

  return getFallbackAvatar(name, party, partyCode);
}
