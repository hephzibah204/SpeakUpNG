import { NextResponse } from 'next/server';
import { queryAll } from '@/lib/db';
import { INEC_2027_PRESIDENTIAL, INEC_2027_SOURCE_URL } from '@/lib/inec-2027-presidential';
import governorshipData from '@/lib/inec-2027/governorship.json';
import senateData from '@/lib/inec-2027/senate.json';
import repsData from '@/lib/inec-2027/reps.json';
import assemblyData from '@/lib/inec-2027/assembly.json';

/**
 * 2027 candidates: served from the INEC final lists bundled in
 * lib/inec-2027/ (parsed from INEC's own published PDFs, every row
 * carrying its INEC source_url), NOT from the election_candidates
 * table. The table still holds pre-INEC rows seeded 2026-10-31 by
 * scripts/update-website-latest-2026.ts (wrong tickets: Atiku as PDP,
 * Obi as LP, Fubara as a Rivers candidate, etc.). Until the INEC seed
 * scripts have run against the live DB, this static source is the only
 * correct one, so the API prefers it for the five INEC-covered races.
 * Other years and types (e.g. lga, which INEC does not publish) still
 * read from the database below.
 */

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

function shapeStatic(type: string, rows: InecRow[], stateFilter: string) {
  return rows
    // Attach the candidate's index in the FULL dataset before any
    // filtering, so the id is stable no matter which state filter a
    // page fetches with. /candidate/[id] profiles and the biography
    // dataset key on this id — it must never depend on the filter.
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !stateFilter || r.state === stateFilter)
    .map(({ r, i }) => ({
      id: `inec-2027-${type}-${i}`,
      election_year: 2027,
      election_type: type,
      candidate_name: r.candidate_name,
      running_mate: r.running_mate || null,
      party: r.party,
      party_code: r.party_code,
      state: r.state || '',
      district: r.district || null,
      constituency: r.district || null,
      age: r.age ?? null,
      gender: r.gender || null,
      status: 'confirmed',
      source_url: r.source_url,
      photo_url: null,
    }))
    .sort((a, b) =>
      (a.state || '').localeCompare(b.state || '') ||
      a.candidate_name.localeCompare(b.candidate_name)
    );
}

function inec2027(type: string, state: string) {
  switch (type) {
    case 'presidential':
      return shapeStatic(
        type,
        INEC_2027_PRESIDENTIAL.map((t) => ({
          party_code: t.party_code,
          party: t.party,
          candidate_name: t.candidate_name,
          running_mate: t.running_mate,
          age: t.candidate_age,
          source_url: INEC_2027_SOURCE_URL,
        })),
        state
      );
    case 'governorship':
      return shapeStatic(type, governorshipData as InecRow[], state);
    case 'senate':
      return shapeStatic(type, senateData as InecRow[], state);
    case 'reps':
      return shapeStatic(type, repsData as InecRow[], state);
    case 'assembly':
      return shapeStatic(type, assemblyData as InecRow[], state);
    default:
      return null;
  }
}

const KNOWN_TYPES = ['presidential', 'governorship', 'senate', 'reps', 'assembly', 'lga'];

/**
 * Honest error shape: { error: { code, message } } with a real HTTP
 * status. A database failure must never masquerade as
 * 200 { candidates: [] } — that reads to a voter as "nobody is
 * contesting this seat". Messages stay plain and internal-free;
 * the detail goes to the server log only.
 */
function errorResponse(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const yearRaw = searchParams.get('year') || '2027';
  const type = searchParams.get('type') || 'presidential';
  const state = searchParams.get('state') || '';

  if (!/^\d{4}$/.test(yearRaw)) {
    return errorResponse(400, 'invalid_year', 'Choose a valid election year.');
  }
  if (!KNOWN_TYPES.includes(type)) {
    return errorResponse(400, 'invalid_type', 'Choose a valid election race.');
  }
  const year = parseInt(yearRaw, 10);

  try {
    if (year === 2027) {
      const staticCandidates = inec2027(type, state);
      if (staticCandidates) {
        return NextResponse.json({ candidates: staticCandidates, count: staticCandidates.length });
      }
    }

    // Join with politicians and officials to dynamically retrieve any uploaded photo_url
    let sql = `
      SELECT ec.*,
             COALESCE(p.photo_url, o.photo_url) as photo_url
      FROM election_candidates ec
      LEFT JOIN politicians p ON ec.politician_id = p.id OR LOWER(ec.candidate_name) = LOWER(p.full_name) OR LOWER(ec.candidate_name) = LOWER(p.common_name)
      LEFT JOIN officials o ON ec.official_id = o.id OR LOWER(ec.candidate_name) = LOWER(o.full_name)
      WHERE ec.election_year = ? AND ec.election_type = ?
    `;
    const params: unknown[] = [year, type];
    if (state) { sql += ' AND ec.state = ?'; params.push(state); }
    sql += ' ORDER BY ec.state ASC, ec.candidate_name ASC';

    try {
      const candidates = await queryAll(sql, params);
      return NextResponse.json({ candidates, count: candidates.length });
    } catch (joinError) {
      // Fallback in case table structure or joins fail. If this also
      // fails, the outer catch returns a real error — never empty 200.
      console.error('election-candidates join query failed, trying plain query:', joinError);
      let fallbackSql = 'SELECT * FROM election_candidates WHERE election_year = ? AND election_type = ?';
      const fallbackParams: unknown[] = [year, type];
      if (state) { fallbackSql += ' AND state = ?'; fallbackParams.push(state); }
      fallbackSql += ' ORDER BY state ASC, candidate_name ASC';
      const fallbackCandidates = await queryAll(fallbackSql, fallbackParams);
      return NextResponse.json({ candidates: fallbackCandidates, count: fallbackCandidates.length });
    }
  } catch (error) {
    console.error('election-candidates error:', error);
    return errorResponse(
      503,
      'candidates_unavailable',
      'The candidate list could not be loaded right now. Please try again in a moment.'
    );
  }
}
