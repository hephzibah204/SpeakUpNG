import { NextResponse } from 'next/server';
import { queryAll } from '@/lib/db';
import { computeDnaScore } from '@/lib/dna-score';

/**
 * Political DNA Score — computed ONLY from real citizen ratings stored on
 * officials (the *_avg columns maintained from public_ratings), scaled
 * 0-100. Officials with no ratings return no score.
 *
 * This route previously read the official_dna_scores table, whose only
 * data source was scripts/seed-dna-scores.ts — a seed file containing
 * invented per-dimension scores (integrity, leadership, etc.) for named
 * officials. Those numbers were fabricated, so the table is no longer
 * read and the seed was deleted (2026-12-01, AI-slop audit).
 */

const DNA_DIMENSIONS = [
  'accountability',
  'service',
  'transparency',
  'responsiveness',
  'power',
  'security',
  'economic_stability',
  'education',
  'healthcare',
] as const;

function toDna(o: any) {
  const dna: Record<string, unknown> = {
    official_id: o.id,
    full_name: o.full_name,
    common_name: o.common_name ?? null,
    role: o.role ?? null,
    state: o.state ?? null,
    photo_url: o.photo_url ?? null,
    rating_count: Number(o.rating_count) || 0,
    overall_score: computeDnaScore(o, [...DNA_DIMENSIONS]),
    updated_at: null,
  };
  for (const key of DNA_DIMENSIONS) {
    const avg = parseFloat(o[`${key}_avg`]);
    dna[key] = !isNaN(avg) && avg > 0 ? Math.round((avg / 5) * 100) : 0;
  }
  return dna;
}

const SELECT = `
  SELECT id, full_name, common_name, role, state, photo_url,
    accountability_avg, service_avg, transparency_avg, responsiveness_avg,
    power_avg, security_avg, economic_stability_avg, education_avg,
    healthcare_avg, rating_count
  FROM officials
  WHERE rating_count > 0`;

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const officialId = searchParams.get('official_id') || '';

  try {
    if (officialId) {
      const rows = await queryAll(`${SELECT} AND id = ? LIMIT 1`, [officialId]);
      if (rows.length === 0) {
        return NextResponse.json({ dna: null }, { status: 404 });
      }
      return NextResponse.json({ dna: toDna(rows[0]) });
    }

    const rows = await queryAll(SELECT);
    const dna = rows
      .map(toDna)
      .sort((a, b) => Number(b.overall_score) - Number(a.overall_score));
    return NextResponse.json({ dna });
  } catch (error) {
    console.error('Error in GET /api/officials/dna:', error);
    return NextResponse.json({ dna: null, error: 'Internal server error' }, { status: 500 });
  }
}
