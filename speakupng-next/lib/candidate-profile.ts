import { INEC_2027_PRESIDENTIAL, INEC_2027_SOURCE_URL } from '@/lib/inec-2027-presidential';
import governorshipData from '@/lib/inec-2027/governorship.json';
import senateData from '@/lib/inec-2027/senate.json';
import repsData from '@/lib/inec-2027/reps.json';
import assemblyData from '@/lib/inec-2027/assembly.json';

/**
 * The central candidate registry for the whole platform.
 *
 * Every surface that shows a 2027 candidate — homepage, /candidates,
 * /elections/2027, My Ballot, media — links to the one profile page
 * /candidate/[id]. The id is the same stable id the candidates API
 * emits (`inec-2027-<race>-<index in the full INEC dataset>`), so a
 * link built anywhere resolves to the same person everywhere.
 */

export type RaceType = 'presidential' | 'governorship' | 'senate' | 'reps' | 'assembly';

export interface CandidateRecord {
  id: string;
  type: RaceType;
  candidate_name: string;
  running_mate: string | null;
  party: string;
  party_code: string;
  state: string;
  district: string | null;
  age: number | null;
  gender: string | null;
  source_url: string;
}

export const RACE_LABELS: Record<RaceType, string> = {
  presidential: 'President',
  governorship: 'Governor',
  senate: 'Senator',
  reps: 'House of Representatives',
  assembly: 'State House of Assembly',
};

export const RACE_ELECTION_DATE: Record<RaceType, string> = {
  presidential: '16 January 2027',
  governorship: '6 February 2027',
  senate: '16 January 2027',
  reps: '16 January 2027',
  assembly: '6 February 2027',
};

interface InecRow {
  state?: string;
  district?: string;
  party_code: string;
  party: string;
  candidate_name: string;
  running_mate?: string;
  age?: number | null;
  gender?: string;
  source_url: string;
}

function build(type: RaceType, rows: InecRow[]): CandidateRecord[] {
  return rows.map((r, i) => ({
    id: `inec-2027-${type}-${i}`,
    type,
    candidate_name: r.candidate_name,
    running_mate: r.running_mate || null,
    party: r.party,
    party_code: r.party_code,
    state: r.state || '',
    district: r.district || null,
    age: r.age ?? null,
    gender: r.gender || null,
    source_url: r.source_url,
  }));
}

const BY_ID = new Map<string, CandidateRecord>();
const BY_TYPE = new Map<RaceType, CandidateRecord[]>();

function register(type: RaceType, rows: InecRow[]) {
  const records = build(type, rows);
  BY_TYPE.set(type, records);
  for (const rec of records) BY_ID.set(rec.id, rec);
}

register(
  'presidential',
  INEC_2027_PRESIDENTIAL.map((t) => ({
    party_code: t.party_code,
    party: t.party,
    candidate_name: t.candidate_name,
    running_mate: t.running_mate,
    age: t.candidate_age,
    source_url: INEC_2027_SOURCE_URL,
  }))
);
register('governorship', governorshipData as InecRow[]);
register('senate', senateData as InecRow[]);
register('reps', repsData as InecRow[]);
register('assembly', assemblyData as InecRow[]);

export function getCandidateById(id: string): CandidateRecord | undefined {
  return BY_ID.get(id);
}

export function getCandidatesByType(type: RaceType): CandidateRecord[] {
  return BY_TYPE.get(type) || [];
}

/** Everyone contesting the same seat (same race + state + district). */
export function getRivals(rec: CandidateRecord): CandidateRecord[] {
  return (BY_TYPE.get(rec.type) || []).filter(
    (c) =>
      c.id !== rec.id &&
      c.state === rec.state &&
      (c.district || '') === (rec.district || '')
  );
}

export function candidateProfilePath(id: string): string {
  return `/candidate/${id}`;
}

/** Seat description, e.g. "Governor — Rivers" or "Senator — Kaduna Central". */
export function seatLabel(rec: CandidateRecord): string {
  const race = RACE_LABELS[rec.type];
  if (rec.type === 'presidential') return 'President of Nigeria';
  if (rec.type === 'governorship') return `${race} — ${rec.state} State`;
  return `${race} — ${rec.district || rec.state}`;
}
