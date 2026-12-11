import { NextResponse } from 'next/server';
import { queryAll } from '@/lib/db';
import { likePattern, search2027Candidates } from '@/lib/search-helpers';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get('q') || '').trim();

  if (!q) {
    return NextResponse.json({ results: [] });
  }

  const searchTerm = likePattern(q);
  // politicians.is_active is INTEGER (1/0) — passing boolean true made
  // Postgres reject the whole Promise.all, and the old catch turned
  // that into an honest-looking empty result for every query.
  const sources = [
    queryAll(
      "SELECT id, full_name AS name, common_name, role, tier, 'official' AS type FROM officials WHERE status = ? AND (LOWER(full_name) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(common_name, '')) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(role, '')) LIKE ? ESCAPE '\\') LIMIT 10",
      ['active', searchTerm, searchTerm, searchTerm]
    ),
    queryAll(
      "SELECT id, full_name AS name, common_name, aspiration_title AS role, party, 'politician' AS type FROM politicians WHERE is_active = ? AND (LOWER(full_name) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(common_name, '')) LIKE ? ESCAPE '\\') LIMIT 10",
      [1, searchTerm, searchTerm]
    ),
    queryAll(
      "SELECT id, title AS name, summary AS role, published_at AS created_at, 'news' AS type FROM news_items WHERE moderation_status = ? AND (LOWER(title) LIKE ? ESCAPE '\\' OR LOWER(COALESCE(summary, '')) LIKE ? ESCAPE '\\') LIMIT 10",
      ['approved', searchTerm, searchTerm]
    ),
  ];

  const settled = await Promise.allSettled(sources);
  const candidates = search2027Candidates(q);
  const failed = settled.filter((s) => s.status === 'rejected');
  for (const f of failed) {
    console.error('Search source failed:', (f as PromiseRejectedResult).reason);
  }

  const results = [
    ...settled.flatMap((s) => (s.status === 'fulfilled' ? s.value : [])),
    ...candidates,
  ];

  // Never dress a failure up as "no results": if every database
  // source failed and the candidate lists found nothing, say so.
  if (failed.length === sources.length && candidates.length === 0) {
    return NextResponse.json(
      { error: 'Search is unavailable right now. Try again.' },
      { status: 500 }
    );
  }

  return NextResponse.json(
    failed.length > 0 ? { results, partial: true } : { results }
  );
}
