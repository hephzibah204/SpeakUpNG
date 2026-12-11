import { INEC_2027_PRESIDENTIAL } from './inec-2027-presidential';
import governorshipData from './inec-2027/governorship.json';
import senateData from './inec-2027/senate.json';
import repsData from './inec-2027/reps.json';
import assemblyData from './inec-2027/assembly.json';

/** Escape LIKE wildcards so a query is matched literally.
 * Pair with `ESCAPE '\'` in the SQL. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

export function likePattern(query: string): string {
  return `%${escapeLike(query.toLowerCase())}%`;
}

interface InecRow {
  state?: string;
  district?: string;
  party_code: string;
  party: string;
  candidate_name: string;
  running_mate?: string;
}

export interface CandidateSearchResult {
  id: string;
  name: string;
  role: string;
  type: 'candidate';
  party: string;
  party_code: string;
  state: string;
  district: string | null;
}

const RACES: Array<{ type: string; label: string; rows: InecRow[] }> = [
  {
    type: 'presidential',
    label: 'Presidential candidate',
    rows: INEC_2027_PRESIDENTIAL.map((t) => ({
      party_code: t.party_code,
      party: t.party,
      candidate_name: t.candidate_name,
      running_mate: t.running_mate,
    })),
  },
  { type: 'governorship', label: 'Governorship candidate', rows: governorshipData as InecRow[] },
  { type: 'senate', label: 'Senate candidate', rows: senateData as InecRow[] },
  { type: 'reps', label: 'House of Representatives candidate', rows: repsData as InecRow[] },
  { type: 'assembly', label: 'State Assembly candidate', rows: assemblyData as InecRow[] },
];

/**
 * Search the bundled INEC 2027 final lists (same static source and
 * same positional ids as /api/election-candidates, so result ids open
 * the right /candidate/[id] profile). Literal substring match on
 * candidate and running-mate names — no wildcards.
 */
export function search2027Candidates(query: string, limit = 10): CandidateSearchResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const out: CandidateSearchResult[] = [];
  for (const race of RACES) {
    race.rows.forEach((r, i) => {
      if (out.length >= limit) return;
      const hit =
        r.candidate_name.toLowerCase().includes(q) ||
        (r.running_mate ?? '').toLowerCase().includes(q);
      if (!hit) return;
      out.push({
        id: `inec-2027-${race.type}-${i}`,
        name: r.candidate_name,
        role: `2027 ${race.label}${r.state ? ` — ${r.state}` : ''}${r.district ? ` (${r.district})` : ''}`,
        type: 'candidate',
        party: r.party,
        party_code: r.party_code,
        state: r.state || '',
        district: r.district || null,
      });
    });
    if (out.length >= limit) break;
  }
  return out;
}
