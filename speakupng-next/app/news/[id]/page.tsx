import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { queryAll, queryFirst } from '@/lib/db';
import { ensureBrief, BriefSourceRow } from '@/lib/news-brief';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

interface NewsRow extends BriefSourceRow {
  published_at?: string | null;
  created_at?: string | null;
  image_url?: string | null;
}

async function getItem(id: string): Promise<NewsRow | undefined> {
  return queryFirst<NewsRow>(
    `SELECT id, title, url, summary, site_name, published_at, created_at, image_url, content_text, raw_json
     FROM news_items
     WHERE id = ? AND moderation_status = 'approved'`,
    [id]
  );
}

function formatDate(value?: string | null) {
  if (!value) return '';
  const d = new Date(value);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-NG', { year: 'numeric', month: 'long', day: 'numeric' });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const item = await getItem(id);
  if (!item) return { title: 'Story not found' };
  return {
    title: item.title,
    description: item.summary || undefined,
    openGraph: {
      title: item.title,
      description: item.summary || undefined,
      url: `https://evote.ng/news/${item.id}`,
      images: item.image_url ? [item.image_url] : undefined,
    },
  };
}

export default async function NewsArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const item = await getItem(id);
  if (!item) notFound();

  const brief = await ensureBrief(item);
  const related = await queryAll<NewsRow>(
    `SELECT id, title, site_name, published_at, image_url
     FROM news_items
     WHERE moderation_status = 'approved' AND id <> ?
     ORDER BY published_at DESC
     LIMIT 3`,
    [id]
  );

  const sourceName = item.site_name || 'the original outlet';

  return (
    <div className="min-h-screen bg-[#101210] text-zinc-100">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Link href="/news" className="text-sm text-[#00b368] hover:underline font-semibold">
          ← All news
        </Link>

        <div className="flex items-center gap-2 text-xs text-zinc-400 mt-6">
          <span className="font-semibold text-zinc-200">{sourceName}</span>
          <span aria-hidden="true">·</span>
          <span>{formatDate(item.published_at || item.created_at)}</span>
          <span aria-hidden="true">·</span>
          <span className="uppercase tracking-wider text-[#00b368] font-bold">Evote brief</span>
        </div>

        <h1 className="text-3xl md:text-4xl font-extrabold leading-tight mt-3">
          {brief?.headline || item.title}
        </h1>
        {brief?.dek && <p className="text-lg text-zinc-300 mt-3 leading-relaxed">{brief.dek}</p>}

        {item.image_url && (
          <img
            src={item.image_url}
            alt=""
            className="w-full rounded-2xl mt-6 object-cover max-h-96 bg-[#1d211b]"
          />
        )}

        {brief ? (
          <>
            {brief.key_points.length > 0 && (
              <div className="bg-[#1d211b] border border-[#2c312a] rounded-2xl p-5 mt-8">
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#00b368] mb-3">
                  Key points
                </h2>
                <ul className="space-y-2">
                  {brief.key_points.map((point, i) => (
                    <li key={i} className="flex gap-2 text-zinc-200 leading-relaxed">
                      <span className="text-[#00b368] mt-0.5" aria-hidden="true">
                        ▸
                      </span>
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="mt-8 space-y-5">
              {brief.paragraphs.map((paragraph, i) => (
                <p key={i} className="text-zinc-200 leading-[1.85] text-[1.05rem]">
                  {paragraph}
                </p>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-8 space-y-5">
            {item.summary && (
              <p className="text-zinc-200 leading-[1.85] text-[1.05rem]">{item.summary}</p>
            )}
            <p className="text-zinc-400 leading-relaxed">
              Our full brief of this story is being prepared. You can read the complete report
              from {sourceName} below in the meantime.
            </p>
          </div>
        )}

        <div className="bg-[#1d211b] border border-[#2c312a] rounded-2xl p-5 mt-10">
          <p className="text-sm text-zinc-400 leading-relaxed">
            This is an original Evote brief written from reporting by {sourceName}. Facts and
            figures are as reported by the outlet; the full story, in the outlet&apos;s own
            words, is at the link below.
          </p>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-block mt-3 bg-[#00b368] text-white font-bold px-5 py-2.5 rounded-xl hover:bg-[#00a05c] transition-colors"
          >
            Read the original at {sourceName} →
          </a>
        </div>

        {related.length > 0 && (
          <div className="mt-12">
            <h2 className="text-xl font-extrabold mb-4">More top stories</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              {related.map((story) => (
                <Link
                  key={story.id}
                  href={`/news/${story.id}`}
                  className="block bg-[#1d211b] border border-[#2c312a] rounded-2xl overflow-hidden hover:border-[#00b368]/50 transition-colors"
                >
                  {story.image_url && (
                    <img src={story.image_url} alt="" className="w-full h-28 object-cover" />
                  )}
                  <div className="p-4">
                    <div className="text-xs text-zinc-400 mb-1">
                      {story.site_name} · {formatDate(story.published_at)}
                    </div>
                    <div className="font-bold text-sm leading-snug">{story.title}</div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
