import { NextResponse } from 'next/server';
import { queryAll } from '@/lib/db';

export const revalidate = 0; // Disable cache for live stats

export async function GET() {
  try {
    const baselines = await queryAll(`
      SELECT 
        zone_name as name, 
        apc_base as apc, 
        ndc_base as ndc, 
        pdp_base as pdp, 
        electoral_weight as weight 
      FROM prediction_baselines
      ORDER BY electoral_weight DESC
    `);

    if (!baselines || baselines.length === 0) {
      // No baselines stored. Return an empty list so the page shows an honest
      // empty state — never invent zonal percentages (removed 2026-12-01,
      // AI-slop audit: the previous hardcoded fallback fabricated a forecast).
      return NextResponse.json({ baselines: [] });
    }

    return NextResponse.json({ baselines });
  } catch (err) {
    console.error('Error fetching prediction baselines:', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
