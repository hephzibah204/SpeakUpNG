import { NextResponse } from 'next/server';
import { createHash, randomUUID } from 'crypto';
import { queryAll, queryRun } from '@/lib/db';
import { ensureBrief, BriefSourceRow } from '@/lib/news-brief';

/**
 * Real-news ingestion for SpeakUpNG / Evote.ng.
 *
 * Fetches the official RSS feeds of established Nigerian news outlets,
 * keeps politics / governance / economy items, and inserts them into
 * news_items as approved (these are tier-1/tier-2 outlets already
 * registered in news_sources). Dedupe is by URL (UNIQUE) + content_hash.
 *
 * Replaces the deleted fabricated seed-news-items.ts: every item here is
 * a real article, at its real URL, with its real publication time and
 * the outlet's own summary text. Nothing is invented or rewritten.
 *
 * Trigger: Vercel Cron (see vercel.json) sends
 *   Authorization: Bearer <CRON_SECRET>
 * The same header can be used to trigger a run manually.
 */

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface FeedSource {
  id: string;
  name: string;
  home_url: string;
  feed_url: string;
  tier: 'tier1' | 'tier2';
}

// Feed URLs verified live on 2026-12-01 (HTTP 200 with same-day items)
// for the first six; the remaining four are the outlets' official /feed
// endpoints — a feed that fails is reported in the run result and simply
// contributes nothing, it never blocks the others.
const SOURCES: FeedSource[] = [
  { id: 'src_rss_premiumtimes', name: 'Premium Times', home_url: 'https://www.premiumtimesng.com', feed_url: 'https://www.premiumtimesng.com/feed', tier: 'tier1' },
  { id: 'src_rss_punch', name: 'Punch', home_url: 'https://punchng.com', feed_url: 'https://punchng.com/feed', tier: 'tier1' },
  { id: 'src_rss_businessday', name: 'BusinessDay', home_url: 'https://businessday.ng', feed_url: 'https://businessday.ng/feed', tier: 'tier1' },
  { id: 'src_rss_dailytrust', name: 'Daily Trust', home_url: 'https://dailytrust.com', feed_url: 'https://dailytrust.com/feed', tier: 'tier1' },
  { id: 'src_rss_thisday', name: 'ThisDay', home_url: 'https://www.thisdaylive.com', feed_url: 'https://www.thisdaylive.com/feed', tier: 'tier1' },
  { id: 'src_rss_dailypost', name: 'Daily Post', home_url: 'https://dailypost.ng', feed_url: 'https://dailypost.ng/feed', tier: 'tier2' },
  { id: 'src_rss_vanguard', name: 'Vanguard', home_url: 'https://www.vanguardngr.com', feed_url: 'https://www.vanguardngr.com/feed', tier: 'tier1' },
  { id: 'src_rss_thecable', name: 'TheCable', home_url: 'https://www.thecable.ng', feed_url: 'https://www.thecable.ng/feed', tier: 'tier1' },
  { id: 'src_rss_channels', name: 'Channels TV', home_url: 'https://www.channelstv.com', feed_url: 'https://www.channelstv.com/feed', tier: 'tier1' },
  { id: 'src_rss_guardian', name: 'The Guardian Nigeria', home_url: 'https://guardian.ng', feed_url: 'https://guardian.ng/feed', tier: 'tier1' },
];

const RELEVANCE = [
  'election', 'inec', 'senate', 'house of reps', 'representatives', 'governor',
  'president', 'tinubu', 'apc', 'pdp', 'labour party', 'adc', 'nnpp', 'sdp',
  'court', 'supreme court', 'judiciary', 'policy', 'budget', 'naira', 'economy',
  'economic', 'minister', 'ministry', 'national assembly', 'assembly', 'vote',
  'voter', 'campaign', 'candidate', 'politic', 'government', 'federal',
  'state house', 'local government', 'democracy', 'ballot', 'petrol', 'fuel',
  'subsidy', 'tax', 'revenue', 'senator', 'lawmaker', 'bill ', 'constitution',
  'security', 'police', 'efcc', 'corruption', 'education', 'health',
];

const MAX_PER_FEED = 12;
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function decodeEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .trim();
}

function stripHtml(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

function tagAttr(block: string, name: string, attr: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*${attr}="([^"]+)"`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

interface FeedItem {
  title: string;
  url: string;
  published_at: Date | null;
  summary: string;
  image_url: string | null;
  categories: string[];
  /** Full story text when the outlet's own feed carries it
   *  (<content:encoded>) — used only as the fact source for the
   *  original Evote brief, never republished verbatim. */
  full_text: string | null;
}

function parseFeed(xml: string): FeedItem[] {
  const items: FeedItem[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || [];
  for (const b of blocks) {
    const title = stripHtml(tag(b, 'title'));
    let url = tag(b, 'link');
    if (!url) url = tagAttr(b, 'guid', '') && /^https?:/.test(tag(b, 'guid')) ? tag(b, 'guid') : '';
    if (!title || !url || !/^https?:\/\//.test(url)) continue;
    const pub = tag(b, 'pubDate') || tag(b, 'dc:date');
    const date = pub ? new Date(pub) : null;
    const summary = stripHtml(tag(b, 'description')).slice(0, 400);
    const encoded = tag(b, 'content:encoded').replace(/<!\[CDATA\[|\]\]>/g, '');
    const fullText = stripHtml(encoded).replace(/\s+/g, ' ').trim().slice(0, 12000);
    const image =
      tagAttr(b, 'media:content', 'url') ||
      tagAttr(b, 'media:thumbnail', 'url') ||
      tagAttr(b, 'enclosure', 'url') ||
      '';
    const categories = [...b.matchAll(/<category[^>]*>([\s\S]*?)<\/category>/gi)].map((m) => stripHtml(m[1]));
    items.push({
      title,
      url,
      published_at: date && !isNaN(date.getTime()) ? date : null,
      summary,
      image_url: /^https?:\/\//.test(image) && /\.(jpe?g|png|webp)/i.test(image) ? image : null,
      categories,
      full_text: fullText.length > 700 ? fullText : null,
    });
  }
  return items;
}

function isRelevant(item: FeedItem): boolean {
  const hay = `${item.title} ${item.summary} ${item.categories.join(' ')}`.toLowerCase();
  return RELEVANCE.some((k) => hay.includes(k));
}

async function ensureSource(s: FeedSource) {
  await queryRun(
    `INSERT INTO news_sources (id, name, home_url, feed_url, ingest_type, credibility_tier, is_active)
     VALUES (?, ?, ?, ?, 'rss', ?, 1)
     ON CONFLICT (feed_url) DO NOTHING`,
    [s.id, s.name, s.home_url, s.feed_url, s.tier]
  );
  const rows = await queryAll<{ id: string }>(`SELECT id FROM news_sources WHERE feed_url = ?`, [s.feed_url]);
  return rows[0]?.id || s.id;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get('authorization');
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const now = Date.now();
  const results: Record<string, unknown>[] = [];
  let totalInserted = 0;

  for (const source of SOURCES) {
    try {
      const sourceId = await ensureSource(source);
      const res = await fetch(source.feed_url, {
        headers: { 'user-agent': 'Mozilla/5.0 (compatible; SpeakUpNG-NewsIngest/1.0)' },
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) {
        results.push({ source: source.name, error: `HTTP ${res.status}` });
        continue;
      }
      const xml = await res.text();
      const items = parseFeed(xml)
        .filter((i) => !/\/(promoted|sponsored)\//i.test(i.url))
        .filter((i) => isRelevant(i))
        .filter((i) => !i.published_at || now - i.published_at.getTime() < MAX_AGE_MS)
        .slice(0, MAX_PER_FEED);

      let inserted = 0;
      for (const item of items) {
        const hash = createHash('sha256').update(item.url).digest('hex');
        const raw = {
          title: item.title,
          url: item.url,
          summary: item.summary,
          site_name: source.name,
          published_at: item.published_at?.toISOString() || null,
          category: 'News',
          via: 'rss-ingest',
          full_text: item.full_text,
        };
        const r = await queryRun(
          `INSERT INTO news_items
             (id, source_id, title, url, published_at, content_hash, raw_json, summary,
              topic, categories, is_politics, image_url, site_name, moderation_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved')
           ON CONFLICT (url) DO NOTHING`,
          [
            `ni_${randomUUID()}`,
            sourceId,
            item.title.slice(0, 500),
            item.url,
            item.published_at ? item.published_at.toISOString() : new Date().toISOString(),
            hash,
            JSON.stringify(raw),
            item.summary || null,
            'politics',
            JSON.stringify(item.categories.slice(0, 5)),
            1,
            item.image_url,
            source.name,
          ]
        );
        inserted += r.changes;
      }
      totalInserted += inserted;
      results.push({ source: source.name, fetched: items.length, inserted });
    } catch (err) {
      console.error('news-ingest source failed:', err);
      results.push({ source: source.name, error: 'ingest failed' });
    }
  }

  // Pre-warm Evote briefs for the newest stories so most article pages
  // open instantly; anything left generates on first read (see /news/[id]).
  // Best-effort: a failure here never fails the ingest itself.
  let briefsWarmed = 0;
  try {
    const pending = await queryAll(
      `SELECT id, title, summary, site_name, url, content_text, raw_json
       FROM news_items
       WHERE moderation_status = 'approved' AND (content_text IS NULL OR content_text = '')
       ORDER BY published_at DESC
       LIMIT 4`
    );
    for (const row of pending) {
      const brief = await ensureBrief(row as unknown as BriefSourceRow);
      if (brief) briefsWarmed++;
    }
  } catch {
    // Brief warming is optional; the ingest result stands without it.
  }

  return NextResponse.json({ ok: true, totalInserted, results, briefsWarmed });
}
