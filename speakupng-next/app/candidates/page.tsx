'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import Link from 'next/link';
import PartyFlag, { getPartyColorHex } from '@/components/PartyFlag';
import { getCandidatePhoto, getFallbackAvatar } from '@/lib/candidate-portraits';

type RaceTier = 'presidential' | 'governorship' | 'senate' | 'reps' | 'assembly' | 'lga';

interface Candidate {
  id: string;
  candidate_name: string;
  party: string;
  party_code?: string;
  state?: string;
  district?: string;
  running_mate?: string;
  status: 'confirmed' | 'expected';
  cleared_at?: string;
  source_url: string;
  photo_url?: string;
}

export default function CandidatesPage() {
  const [tab, setTab] = useState<RaceTier>('presidential');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [visibleCount, setVisibleCount] = useState(60);
  const [reloadKey, setReloadKey] = useState(0);

  // Carry the race in from links like /candidates?tab=senate (homepage
  // race cards, profile back-links) instead of always landing on
  // Presidential.
  const hydrated = useRef(false);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const t = params.get('tab');
    if (t && ['presidential', 'governorship', 'senate', 'reps', 'assembly', 'lga'].includes(t)) {
      setTab(t as RaceTier);
    }
    // Refresh mid-search / shared link: the search term rides in ?q=.
    const qParam = params.get('q');
    if (qParam) setSearch(qParam.slice(0, 80));
    hydrated.current = true;
  }, []);

  // Keep the URL shareable and refresh-safe without a router round-trip.
  useEffect(() => {
    if (!hydrated.current) return;
    const params = new URLSearchParams(window.location.search);
    params.set('tab', tab);
    if (search.trim()) params.set('q', search.trim());
    else params.delete('q');
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
  }, [tab, search]);

  useEffect(() => {
    setLoading(true);
    setLoadError(false);
    setVisibleCount(60);
    const controller = new AbortController();
    fetch(`/api/election-candidates?year=2027&type=${tab}`, { signal: controller.signal })
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(data => setCandidates(data.candidates || []))
      .catch(err => {
        if (err?.name === 'AbortError') return;
        setCandidates([]);
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [tab, reloadKey]);

  const q = search.trim().toLowerCase();
  // Assembly is 9,802 rows — memoise so re-renders don't rescan it.
  const filtered = useMemo(() => candidates.filter(c =>
    !q ||
    c.candidate_name.toLowerCase().includes(q) ||
    c.party.toLowerCase().includes(q) ||
    c.party_code?.toLowerCase().includes(q) ||
    c.running_mate?.toLowerCase().includes(q) ||
    c.state?.toLowerCase().includes(q) ||
    c.district?.toLowerCase().includes(q)
  ), [candidates, q]);
  // Assembly alone is 9,802 rows: rendering every card at once hangs
  // phone browsers. Render a page at a time; search still scans all.
  const visible = filtered.slice(0, visibleCount);

  const tierLabels: Record<RaceTier, { label: string }> = {
    presidential: { label: 'Presidential' },
    governorship: { label: 'Governorship' },
    senate: { label: 'Senate (109 Districts)' },
    reps: { label: 'House of Reps (360 Constituencies)' },
    assembly: { label: 'State Assembly' },
    lga: { label: 'LGA Chairmanship' },
  };

  return (
    <div className="min-h-screen bg-[#141714] text-[#f8f7f2] font-sans pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
          <div>
            <h1 className="text-4xl font-extrabold font-display text-white mb-2">2027 Candidate Directory</h1>
            <p className="text-[#6b7163] text-sm">Official party flagbearers and declared contestants across all tiers of the 2027 general elections.</p>
          </div>
          <Link
            href={`/elections/2027?tab=${tab}`}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-accent hover:brightness-110 text-paper font-semibold text-xs rounded transition-colors self-start sm:self-auto"
          >
            <span>Cast mock vote</span>
            <span aria-hidden="true">&rarr;</span>
          </Link>
        </div>

        {/* Race Tier Switcher */}
        <div className="flex gap-2 mb-6 overflow-x-auto no-scrollbar pb-1">
          {(['presidential', 'governorship', 'senate', 'reps', 'assembly', 'lga'] as RaceTier[]).map((tierKey) => (
            <button
              key={tierKey}
              aria-pressed={tab === tierKey}
              onClick={() => setTab(tierKey)}
              className={`px-3 py-1.5 rounded text-xs font-medium border transition-colors whitespace-nowrap ${
                tab === tierKey
                  ? 'bg-paper-3 border-rule text-ink'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              <span>{tierLabels[tierKey].label}</span>
            </button>
          ))}
        </div>

        <div className="mb-4 p-4 bg-paper-2 border border-rule rounded flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <p className="text-ink text-sm font-semibold mb-0.5">2027 {tierLabels[tab].label} mock poll active</p>
            <p className="text-muted text-xs leading-relaxed">
              Cast your mock ballot for declared contestants and view real-time citizen rankings.
            </p>
          </div>
          <Link
            href={`/elections/2027?tab=${tab}`}
            className="px-4 py-1.5 bg-accent hover:brightness-110 text-paper text-xs font-semibold rounded flex-shrink-0"
          >
            Vote now &rarr;
          </Link>
        </div>

        <p className="text-xs text-[#6b7163] mb-6" aria-live="polite">
          {loading
            ? `Loading ${tierLabels[tab].label} candidates…`
            : `Showing ${visible.length} of ${filtered.length} candidates in ${tierLabels[tab].label}.`}
        </p>

        <input
          type="search"
          aria-label="Search candidates by name, party, district, or state"
          placeholder="Search by candidate name, party, district, or state..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); setVisibleCount(60); }}
          className="w-full max-w-md mb-8 px-4 py-3 border border-[#2c312a] rounded-lg bg-[#1d211b] text-[#f8f7f2] placeholder-[#6b7163] focus:outline-none focus:border-[#00b368] text-sm"
        />

        {loading ? (
          <div className="text-center py-20"><div className="inline-block animate-spin rounded-full h-12 w-12 border-b-2 border-[#00b368]"></div></div>
        ) : loadError ? (
          <div className="text-center py-20 bg-[#1d211b] border border-[#2c312a] rounded-xl text-[#6b7163]">
            <p className="mb-4">The candidate list could not be loaded. Check your connection and try again.</p>
            <button onClick={() => setReloadKey(k => k + 1)} className="px-4 py-2 bg-accent text-paper text-xs font-semibold rounded" >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-20 bg-[#1d211b] border border-[#2c312a] rounded-xl text-[#6b7163]">
            <p className="mb-4">{search ? `No candidates match “${search}” in ${tierLabels[tab].label}.` : `No candidates listed in ${tierLabels[tab].label} yet.`}</p>
            {search && (
              <div className="flex flex-col items-center gap-4">
                <button onClick={() => setSearch('')} className="px-4 py-2 bg-accent text-paper text-xs font-semibold rounded">
                  Clear search and browse all {tierLabels[tab].label} candidates
                </button>
                <p className="text-xs">Or try a party code:</p>
                <div className="flex flex-wrap justify-center gap-2">
                  {['APC', 'PDP', 'LP', 'ADC', 'NNPP'].map(code => (
                    <button
                      key={code}
                      onClick={() => { setSearch(code); setVisibleCount(60); }}
                      className="px-3 py-1.5 border border-[#2c312a] rounded-full text-xs font-bold text-zinc-200 hover:border-[#00b368] hover:text-[#00b368] transition-colors"
                    >
                      {code}
                    </button>
                  ))}
                </div>
                <p className="text-xs max-w-sm leading-relaxed">
                  Still nothing? The candidate may be contesting a different race — switch the
                  race tabs above; your search stays in place.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
          <div className="grid sm:grid-cols-2 gap-4">
            {visible.map(c => {
              const photoSrc = getCandidatePhoto(c.candidate_name, c.photo_url, c.party, c.party_code);
              const partyColor = getPartyColorHex(c.party, c.party_code);

              return (
                <div key={c.id} className="bg-[#1d211b] border border-[#2c312a] hover:border-zinc-600 transition-colors rounded-2xl p-5 shadow-xl flex flex-col justify-between">
                  <div>
                    <div className="flex gap-3.5 items-start mb-3">
                      {/* Candidate Picture — links to the central profile */}
                      <Link
                        href={`/candidate/${c.id}`}
                        className="w-16 h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 bg-zinc-900 shadow-md block"
                        style={{ borderColor: partyColor }}
                      >
                        <img
                          loading="lazy"
                          src={photoSrc}
                          alt={c.candidate_name}
                          className="w-full h-full object-cover object-top"
                          onError={(e) => {
                            e.currentTarget.src = getFallbackAvatar(c.candidate_name, c.party, c.party_code);
                          }}
                        />
                      </Link>

                      {/* Info & Party Flag */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap mb-1">
                          <PartyFlag party={c.party} partyCode={c.party_code} size="sm" />
                          {(c.district || c.state) && (
                            <span className="px-2 py-0.5 bg-zinc-900 border border-[#2c312a] text-zinc-300 rounded text-[9px] font-bold truncate max-w-[150px]">
                              {c.district || `${c.state} State`}
                            </span>
                          )}
                          {c.status === 'expected' && (
                            <span className="px-2 py-0.5 bg-[#e8a020]/10 text-[#e8a020] rounded text-[9px] font-bold uppercase">Expected</span>
                          )}
                        </div>
                        <h3 className="font-extrabold text-white text-base leading-snug truncate">
                          <Link href={`/candidate/${c.id}`} className="hover:text-[#00b368] transition-colors">{c.candidate_name}</Link>
                        </h3>
                        <p className="text-xs text-zinc-400 truncate mt-0.5">{c.party}</p>
                      </div>
                    </div>

                    {c.running_mate && (
                      <p className="text-xs text-[#6b7163] bg-[#141714] border border-[#2c312a] p-2 rounded-lg mt-2">
                        Running mate: <span className="text-zinc-200 font-semibold">{c.running_mate}</span>
                      </p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#2c312a] flex justify-between items-center">
                    <Link
                      href={`/candidate/${c.id}`}
                      className="text-xs font-semibold text-zinc-300 hover:text-[#00b368] transition-colors"
                    >
                      Bio & manifesto →
                    </Link>
                    <Link
                      href={`/elections/2027?tab=${tab}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-paper-3 hover:bg-paper-2 text-accent border border-rule text-xs font-medium transition-colors"
                    >
                      <span>Vote {c.candidate_name.split(' ')[0]}</span>
                      <span aria-hidden="true">&rarr;</span>
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
          {visible.length < filtered.length && (
            <div className="text-center mt-8">
              <button
                onClick={() => setVisibleCount(n => n + 60)}
                className="px-5 py-2.5 bg-accent hover:brightness-110 text-paper text-sm font-semibold rounded"
              >
                Show more candidates ({filtered.length - visible.length} remaining)
              </button>
            </div>
          )}
          </>
        )}

        {candidates[0]?.source_url && (
          <p className="text-[10px] text-[#6b7163] mt-8">
            Source: <a href={candidates[0].source_url} target="_blank" rel="noreferrer" className="text-[#00b368] hover:underline">{candidates[0].source_url}</a>
          </p>
        )}
      </div>
    </div>
  );
}
