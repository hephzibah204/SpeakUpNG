import Link from 'next/link';
import { ElectionCountdown } from '@/components/ElectionCountdown';
import PartyFlag from '@/components/PartyFlag';
import HomeDirectory from '@/components/HomeDirectory';
import { CandidateAvatar } from '@/components/CandidateAvatar';
import { queryAll, queryFirst } from '@/lib/db';
import { INEC_2027_PRESIDENTIAL } from '@/lib/inec-2027-presidential';
import governorshipData from '@/lib/inec-2027/governorship.json';
import senateData from '@/lib/inec-2027/senate.json';
import repsData from '@/lib/inec-2027/reps.json';
import assemblyData from '@/lib/inec-2027/assembly.json';
import { DOSR_EVENT_AMOUNTS } from '@/lib/dosr/rules';

export const dynamic = 'force-dynamic';

/**
 * Homepage — redesigned 2026-12-01 around what the platform now
 * verifiably has: the complete INEC 2027 candidate lists, a live news
 * feed, and the citizen ratings directory (kept intact as the
 * HomeDirectory client section below). Every number on this page is
 * either counted from the bundled INEC datasets or read from the live
 * database at request time. Nothing is hard-coded marketing copy.
 */

const CANDIDATE_TOTAL =
  INEC_2027_PRESIDENTIAL.length +
  governorshipData.length +
  senateData.length +
  repsData.length +
  assemblyData.length;

const RACES = [
  {
    name: 'Presidential',
    tab: 'presidential',
    detail: `${INEC_2027_PRESIDENTIAL.length} tickets on the ballot`,
    note: 'Every candidate and running mate from INEC’s final list',
  },
  {
    name: 'Governorship',
    tab: 'governorship',
    detail: `${governorshipData.length.toLocaleString()} tickets · 28 states`,
    note: 'The eight off-cycle states do not vote in 2027',
  },
  {
    name: 'Senate',
    tab: 'senate',
    detail: `${senateData.length.toLocaleString()} candidates · 109 districts`,
    note: 'Three senatorial districts per state, plus the FCT',
  },
  {
    name: 'House of Representatives',
    tab: 'reps',
    detail: `${repsData.length.toLocaleString()} candidates · 360 constituencies`,
    note: 'Every federal constituency, every party',
  },
  {
    name: 'State Assembly',
    tab: 'assembly',
    detail: `${assemblyData.length.toLocaleString()} candidates · 35 states published`,
    note: 'Borno’s list has not been published by INEC yet',
  },
];

interface NewsItem {
  id: string;
  title: string;
  url: string;
  summary?: string;
  site_name?: string;
  published_at?: string;
  image_url?: string;
}

async function getStats() {
  try {
    const [ratings, officials] = await Promise.all([
      queryFirst<{ count: number }>('SELECT COUNT(*) as count FROM public_ratings'),
      queryFirst<{ count: number }>("SELECT COUNT(*) as count FROM officials WHERE status = 'active'"),
    ]);
    return { ratings: Number(ratings?.count || 0), officials: Number(officials?.count || 0) };
  } catch {
    return { ratings: 0, officials: 0 };
  }
}

async function getLatestNews(): Promise<NewsItem[]> {
  try {
    return await queryAll<NewsItem>(
      `SELECT id, title, url, summary, site_name, published_at, image_url
       FROM news_items
       WHERE moderation_status = 'approved'
       ORDER BY published_at DESC
       LIMIT 6`
    );
  } catch {
    return [];
  }
}

function newsDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export default async function HomePage() {
  const [stats, news] = await Promise.all([getStats(), getLatestNews()]);

  return (
    <div className="min-h-screen bg-paper text-ink font-body">

      {/* ── HERO ── */}
      <section className="relative py-16 sm:py-20 text-center overflow-hidden">
        <div className="relative max-w-4xl mx-auto px-4">
          <div className="mb-4 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-paper-2 border border-rule text-xs text-accent-light font-medium">
            <span>2027 general elections · INEC final lists</span>
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold leading-tight mb-4 text-ink font-display">
            Know your candidates.<br />Rate your leaders.
          </h1>
          <p className="text-muted text-lg max-w-2xl mx-auto mb-8">
            Every 2027 candidate on this platform is taken from INEC’s published final
            lists — {CANDIDATE_TOTAL.toLocaleString()} candidates across all five races.
            Check who is on your ballot, follow the news, and rate the officials serving you now.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <Link
              href="/elections/2027"
              className="px-8 py-3 bg-accent hover:bg-accent-light text-accent-ink font-bold rounded-xl transition-colors text-sm focus-visible:outline-2 focus-visible:outline-focus active:translate-y-0.5"
            >
              See the 2027 candidates
            </Link>
            <Link
              href="/my-ballot"
              className="px-8 py-3 bg-paper-3 hover:bg-paper-2 border border-rule text-accent font-semibold rounded-xl transition-colors text-sm focus-visible:outline-2 focus-visible:outline-focus active:translate-y-0.5 inline-flex items-center gap-2"
            >
              <span>Build &amp; share your ballot</span>
            </Link>
            <a
              href="#directory"
              className="px-8 py-3 border border-rule hover:border-accent-light text-ink hover:text-accent-light font-bold rounded-xl transition-colors text-sm focus-visible:outline-2 focus-visible:outline-focus active:translate-y-0.5"
            >
              Rate officials
            </a>
          </div>
        </div>
      </section>

      {/* ── ELECTION COUNTDOWN ── */}
      <section className="px-4 pb-14">
        <ElectionCountdown />
      </section>

      {/* ── STATS BAR (all figures live or counted from INEC data) ── */}
      <div className="border-y border-rule bg-paper-2">
        <div className="max-w-5xl mx-auto px-4 py-6 grid grid-cols-2 sm:grid-cols-4 gap-6 text-center">
          {[
            { n: CANDIDATE_TOTAL.toLocaleString(), l: 'Verified 2027 candidates' },
            { n: stats.officials > 0 ? stats.officials.toLocaleString() : '—', l: 'Officials indexed' },
            { n: stats.ratings > 0 ? stats.ratings.toLocaleString() : '—', l: 'Citizen ratings' },
            { n: '36 + FCT', l: 'States covered' },
          ].map(({ n, l }) => (
            <div key={l}>
              <div className="text-3xl font-black text-ink font-display tabular-nums">{n}</div>
              <div className="text-xs text-muted mt-1 font-medium">{l}</div>
            </div>
          ))}
        </div>
      </div>


      {/* ── VOTE & EARN (DOSR) ── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="bg-paper-2 border border-rule rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-accent-light mb-2">Vote &amp; Earn</p>
            <h2 className="text-2xl font-extrabold text-ink font-display mb-2">
              Earn {DOSR_EVENT_AMOUNTS.poll_vote} DOSR for your first vote in each poll
            </h2>
            <p className="text-muted text-sm leading-relaxed max-w-2xl">
              Vote in a poll and {DOSR_EVENT_AMOUNTS.poll_vote} DOSR is saved for you on this device.
              You can change your vote at any time — DOSR is earned on your first vote in each poll only.
              Ratings and poll votes are anonymous. Claiming your DOSR is optional and separate:
              it uses your phone number, and your number is never attached to how you voted.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row md:flex-col gap-3 shrink-0">
            <Link href="/polls" className="px-6 py-3 bg-accent hover:bg-accent-light text-accent-ink font-bold rounded-xl transition-colors text-sm text-center focus-visible:outline-2 focus-visible:outline-focus active:translate-y-0.5">
              Vote in a poll
            </Link>
            <Link href="/dashboard" className="px-6 py-3 border border-rule hover:border-accent-light text-ink hover:text-accent-light font-bold rounded-xl transition-colors text-sm text-center focus-visible:outline-2 focus-visible:outline-focus active:translate-y-0.5">
              Claim your DOSR
            </Link>
          </div>
        </div>
      </section>

      {/* ── PRESIDENTIAL TICKETS ── */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
          <div>
            <h2 className="text-2xl font-extrabold text-ink mb-1 font-display">The presidential race</h2>
            <p className="text-muted text-sm">All {INEC_2027_PRESIDENTIAL.length} tickets on the January 2027 ballot, exactly as INEC published them.</p>
          </div>
          <Link href="/elections/2027" className="text-sm text-accent-light hover:underline font-semibold">
            Open the full race tracker
          </Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {INEC_2027_PRESIDENTIAL.map((t, i) => (
            <Link
              key={t.party_code}
              href={`/candidate/inec-2027-presidential-${i}`}
              className="bg-paper-2 border border-rule hover:border-accent rounded-2xl p-4 transition-colors"
            >
              <div className="flex items-center gap-3 mb-3">
                <PartyFlag party={t.party} partyCode={t.party_code} size="lg" />
                <div className="min-w-0">
                  <div className="font-bold text-ink text-sm font-display truncate">{t.party_code}</div>
                  <div className="text-muted text-xs truncate">{t.party}</div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <CandidateAvatar name={t.candidate_name} party={t.party} partyCode={t.party_code} className="w-12 h-12" />
                <div className="min-w-0">
                  <div className="font-semibold text-ink text-sm leading-snug">{t.candidate_name}</div>
                  <div className="text-muted text-xs mt-1">Running mate: {t.running_mate}</div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ── RACE EXPLORER ── */}
      <section className="border-t border-rule bg-paper-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <h2 className="text-2xl font-extrabold text-ink mb-1 font-display">Explore every race</h2>
          <p className="text-muted text-sm mb-6">Candidate rosters for all five 2027 elections, sourced from INEC’s final lists.</p>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {RACES.map((r) => (
              <Link
                key={r.name}
                href={`/candidates?tab=${r.tab}`}
                className="bg-paper border border-rule hover:border-accent rounded-2xl p-6 transition-colors"
              >
                <h3 className="font-bold text-ink font-display">{r.name}</h3>
                <div className="text-accent-light text-sm font-semibold mt-1 tabular-nums">{r.detail}</div>
                <p className="text-muted text-xs leading-relaxed mt-2">{r.note}</p>
              </Link>
            ))}
            <Link
              href="/who-rep"
              className="bg-paper border border-rule hover:border-accent rounded-2xl p-6 transition-colors"
            >
              <h3 className="font-bold text-ink font-display">Who represents me?</h3>
              <div className="text-accent-light text-sm font-semibold mt-1">Find your current reps</div>
              <p className="text-muted text-xs leading-relaxed mt-2">Your senators and House members today, by state and constituency.</p>
            </Link>
          </div>
        </div>
      </section>

      {/* ── LATEST NEWS (real feed, refreshed hourly) ── */}
      {news.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="flex items-end justify-between mb-6 flex-wrap gap-3">
            <div>
              <h2 className="text-2xl font-extrabold text-ink mb-1 font-display">Latest news</h2>
              <p className="text-muted text-sm">Politics and governance coverage from Nigeria’s major outlets, updated hourly.</p>
            </div>
            <Link href="/news" className="text-sm text-accent-light hover:underline font-semibold">
              All news
            </Link>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {news.map((item) => (
              <a
                key={item.id}
                href={`/news/${item.id}`}
                className="bg-paper-2 border border-rule hover:border-accent rounded-2xl overflow-hidden transition-colors flex flex-col"
              >
                {item.image_url && (
                  <img src={item.image_url} alt="" className="w-full h-36 object-cover bg-paper-3" loading="lazy" />
                )}
                <div className="p-5 flex flex-col gap-2 flex-1">
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <span className="font-semibold text-ink-2">{item.site_name || 'News outlet'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{newsDate(item.published_at)}</span>
                  </div>
                  <h3 className="font-bold text-ink text-sm leading-snug font-display">{item.title}</h3>
                  {item.summary && (
                    <p className="text-muted text-xs leading-relaxed line-clamp-3">{item.summary}</p>
                  )}
                </div>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* ── RATINGS DIRECTORY (existing interactive section) ── */}
      <div id="directory" className="border-t border-rule">
        <HomeDirectory />
      </div>

      {/* ── CIVIC INSIGHTS ── */}
      <section className="border-t border-rule bg-paper-2">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <h2 className="text-2xl font-extrabold text-ink mb-1 font-display">Civic insights and public briefings</h2>
          <p className="text-muted text-sm mb-8">Explanatory reporting and data guides connected to officials and public institutions.</p>
          <div className="grid sm:grid-cols-3 gap-5">
            {[
              { kicker: 'Governance guides', title: 'Accountability frameworks and oversight methods', copy: 'Clear guides on statutory budget timelines, constitutional duties, and citizen petition channels.', href: '/blog', cta: 'Read guides' },
              { kicker: 'Policy updates', title: 'Governance decisions and national policy monitoring', copy: 'Track legislative votes, executive orders, and agency compliance records as they develop.', href: '/news', cta: 'Read news coverage' },
              { kicker: 'Learn', title: 'Civic education hub', copy: 'How elections, budgets and representation work in Nigeria, explained plainly.', href: '/learn', cta: 'Start learning' },
            ].map(({ kicker, title, copy, href, cta }) => (
              <article key={kicker} className="bg-paper border border-rule rounded-2xl p-6">
                <span className="text-xs font-semibold text-accent-light">{kicker}</span>
                <h3 className="font-bold text-ink mt-2 mb-2 text-sm leading-snug font-display">{title}</h3>
                <p className="text-muted text-xs leading-relaxed mb-4">{copy}</p>
                <Link href={href} className="text-xs font-semibold text-accent-light hover:underline">{cta}</Link>
              </article>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
