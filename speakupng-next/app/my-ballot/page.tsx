'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BallotCard, BallotCandidate, BallotPick } from '@/components/BallotCard';
import { getCandidatePhoto, getFallbackAvatar } from '@/lib/candidate-portraits';
import { PartyFlagSvg } from '@/components/PartyFlag';
import { downloadNodeAsPng, shareNodeAsImage, whatsappShareUrl } from '@/lib/share-image';

interface Candidate extends BallotCandidate {
  id?: string;
  district?: string | null;
  state?: string;
}

type RaceKey = 'presidential' | 'governorship' | 'senate' | 'reps' | 'assembly';

const RACE_LABELS: Record<RaceKey, string> = {
  presidential: 'President',
  governorship: 'Governor',
  senate: 'Senator',
  reps: 'House of Reps',
  assembly: 'State Assembly',
};

async function fetchRace(type: RaceKey, state?: string, signal?: AbortSignal): Promise<Candidate[]> {
  const qs = new URLSearchParams({ type });
  if (state) qs.set('state', state);
  const res = await fetch(`/api/election-candidates?${qs.toString()}`, { signal });
  // A failed load is not an empty ballot — throw so the page can show
  // a designed retry state instead of "no candidates listed".
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return (data.candidates || []) as Candidate[];
}

function CandidateOption({
  candidate,
  selected,
  onToggle,
}: {
  candidate: Candidate;
  selected: boolean;
  onToggle: () => void;
}) {
  return (
    <div>
    <button
      type="button"
      onClick={onToggle}
      className={`w-full flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-all ${
        selected
          ? 'border-[#00b368] bg-[#00b368]/15 ring-1 ring-[#00b368]'
          : 'border-white/10 bg-white/[0.03] hover:border-white/25 hover:bg-white/[0.06]'
      }`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={getCandidatePhoto(candidate.candidate_name, candidate.photo_url, candidate.party, candidate.party_code)}
        alt={candidate.candidate_name}
        loading="lazy"
        className="w-10 h-10 rounded-full object-cover flex-shrink-0 bg-white/10"
        onError={(e) => {
          e.currentTarget.src = getFallbackAvatar(candidate.candidate_name, candidate.party, candidate.party_code);
        }}
      />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-white leading-snug truncate">{candidate.candidate_name}</span>
        {candidate.running_mate && (
          <span className="block text-[11px] text-zinc-400 truncate">with {candidate.running_mate}</span>
        )}
      </span>
      <span className="flex items-center gap-1.5 flex-shrink-0">
        <PartyFlagSvg partyCode={candidate.party_code} className="w-6 h-4" />
        <span className="text-[11px] font-extrabold text-zinc-300">{candidate.party_code}</span>
      </span>
      <span
        className={`w-5 h-5 rounded-full border-2 flex-shrink-0 ${
          selected ? 'border-[#00b368] bg-[#00b368]' : 'border-zinc-600'
        }`}
      />
    </button>
    {candidate.id && (
      <div className="text-right mt-1 pr-1">
        <Link
          href={`/candidate/${candidate.id}`}
          className="text-[11px] font-semibold text-zinc-400 hover:text-[#00b368] transition-colors"
        >
          Read bio & manifesto →
        </Link>
      </div>
    )}
    </div>
  );
}

export default function MyBallotPage() {
  const [states, setStates] = useState<string[]>([]);
  const [state, setState] = useState('');
  const [presidential, setPresidential] = useState<Candidate[]>([]);
  const [raceData, setRaceData] = useState<Partial<Record<RaceKey, Candidate[]>>>({});
  const [senateDistrict, setSenateDistrict] = useState('');
  const [repsConstituency, setRepsConstituency] = useState('');
  const [assemblyConstituency, setAssemblyConstituency] = useState('');
  const [picks, setPicks] = useState<Partial<Record<RaceKey, Candidate>>>({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const cardRef = useRef<HTMLDivElement>(null);

  // Presidential list + the state list (from the senate dataset) on mount.
  useEffect(() => {
    const controller = new AbortController();
    setLoadError(false);
    fetchRace('presidential', undefined, controller.signal)
      .then(setPresidential)
      .catch((err) => { if (err?.name !== 'AbortError') setLoadError(true); });
    fetchRace('senate', undefined, controller.signal)
      .then((rows) => {
        const names = [...new Set(rows.map((r) => r.state || '').filter(Boolean))].sort();
        setStates(names);
      })
      .catch((err) => { if (err?.name !== 'AbortError') setLoadError(true); });
    return () => controller.abort();
  }, [reloadKey]);

  // Per-state race data.
  useEffect(() => {
    if (!state) {
      setRaceData({});
      return;
    }
    setLoading(true);
    setLoadError(false);
    const controller = new AbortController();
    setSenateDistrict('');
    setRepsConstituency('');
    setAssemblyConstituency('');
    setPicks((prev) => ({ presidential: prev.presidential }));
    Promise.all([
      fetchRace('governorship', state, controller.signal),
      fetchRace('senate', state, controller.signal),
      fetchRace('reps', state, controller.signal),
      fetchRace('assembly', state, controller.signal),
    ])
      .then(([governorship, senate, reps, assembly]) => {
        setRaceData({ governorship, senate, reps, assembly });
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setRaceData({});
        setLoadError(true);
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    // Rapid state switching: abort the previous state's requests so a
    // slow response can't paint the wrong state's ballot.
    return () => controller.abort();
  }, [state, reloadKey]);

  const districtsOf = (rows?: Candidate[]) =>
    [...new Set((rows || []).map((r) => r.district || '').filter(Boolean))].sort();

  const senateDistricts = useMemo(() => districtsOf(raceData.senate), [raceData.senate]);
  const repsConstituencies = useMemo(() => districtsOf(raceData.reps), [raceData.reps]);
  const assemblyConstituencies = useMemo(() => districtsOf(raceData.assembly), [raceData.assembly]);

  const inDistrict = (rows: Candidate[] | undefined, district: string) =>
    district ? (rows || []).filter((r) => r.district === district) : rows || [];

  const togglePick = (race: RaceKey, candidate: Candidate) => {
    setPicks((prev) => {
      const current = prev[race];
      const next = { ...prev };
      if (current && current.candidate_name === candidate.candidate_name && current.party_code === candidate.party_code) {
        delete next[race];
      } else {
        next[race] = candidate;
      }
      return next;
    });
  };

  const cardPicks: BallotPick[] = useMemo(() => {
    const out: BallotPick[] = [];
    if (picks.presidential) out.push({ office: 'President', candidate: picks.presidential });
    if (picks.governorship) out.push({ office: 'Governor', area: state, candidate: picks.governorship });
    if (picks.senate) out.push({ office: 'Senator', area: senateDistrict || undefined, candidate: picks.senate });
    if (picks.reps) out.push({ office: 'House of Reps', area: repsConstituency || undefined, candidate: picks.reps });
    if (picks.assembly) out.push({ office: 'State Assembly', area: assemblyConstituency || undefined, candidate: picks.assembly });
    return out;
  }, [picks, state, senateDistrict, repsConstituency, assemblyConstituency]);

  const shareText = useMemo(() => {
    const lines = cardPicks.map(
      (p) => `${p.office}: ${p.candidate.candidate_name} (${p.candidate.party_code})`
    );
    return `My 2027 ballot on Evote.ng${state ? ` — ${state} State` : ''}:\n${lines.join('\n')}\n\nBuild yours: https://evote.ng/my-ballot`;
  }, [cardPicks, state]);

  const handleDownload = async () => {
    if (!cardRef.current || busy) return;
    setBusy(true);
    setNotice('');
    try {
      await downloadNodeAsPng(cardRef.current, 'my-2027-ballot.png');
      setNotice('Card downloaded — share it anywhere.');
    } catch {
      setNotice('Could not generate the image. Try the WhatsApp text share below.');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!cardRef.current || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const result = await shareNodeAsImage(cardRef.current, 'my-2027-ballot.png', shareText);
      if (result === 'downloaded') setNotice('Card downloaded — attach it to your WhatsApp status or post.');
    } catch {
      setNotice('Sharing failed on this device. Use Download instead.');
    } finally {
      setBusy(false);
    }
  };

  const renderRaceSection = (
    race: RaceKey,
    rows: Candidate[],
    emptyNote?: string
  ) => (
    <section key={race} className="mt-8">
      <h3 className="text-lg font-extrabold text-white font-display">
        {RACE_LABELS[race]}
        {picks[race] && <span className="ml-2 text-xs font-bold text-[#00b368] uppercase tracking-wider">Picked</span>}
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-400 mt-2">{emptyNote || 'No candidates listed for this selection yet.'}</p>
      ) : (
        <div className="grid sm:grid-cols-2 gap-2 mt-3">
          {rows.map((c) => (
            <CandidateOption
              key={`${race}-${c.candidate_name}-${c.party_code}`}
              candidate={c}
              selected={picks[race]?.candidate_name === c.candidate_name && picks[race]?.party_code === c.party_code}
              onToggle={() => togglePick(race, c)}
            />
          ))}
        </div>
      )}
    </section>
  );

  const selectClass =
    'w-full rounded-xl bg-[#141714] border border-white/15 text-white px-3.5 py-3 text-sm font-semibold focus:outline-none focus:border-[#00b368]';

  return (
    <main className="min-h-screen bg-[#0c0f0c] pb-24">
      <div className="max-w-6xl mx-auto px-4 pt-10">
        <p className="text-[11px] font-extrabold tracking-[0.3em] text-[#00b368]">2027 GENERAL ELECTIONS</p>
        <h1 className="text-3xl sm:text-4xl font-black text-white font-display mt-2">Build your ballot</h1>
        <p className="text-zinc-400 text-sm sm:text-base mt-2 max-w-2xl">
          These are the real candidates on INEC&apos;s official 2027 final lists for your state and constituencies.
          Pick your lineup for each office, then share your ballot card.
        </p>

        {/* Step 1: where you vote */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-8">
          <label className="block">
            <span className="block text-[11px] font-extrabold tracking-wider text-zinc-400 uppercase mb-1.5">Your state</span>
            <select value={state} onChange={(e) => setState(e.target.value)} className={selectClass}>
              <option value="">Select state…</option>
              {states.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-[11px] font-extrabold tracking-wider text-zinc-400 uppercase mb-1.5">Senatorial district</span>
            <select value={senateDistrict} onChange={(e) => setSenateDistrict(e.target.value)} className={selectClass} disabled={!state}>
              <option value="">All districts…</option>
              {senateDistricts.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-[11px] font-extrabold tracking-wider text-zinc-400 uppercase mb-1.5">Federal constituency</span>
            <select value={repsConstituency} onChange={(e) => setRepsConstituency(e.target.value)} className={selectClass} disabled={!state}>
              <option value="">All constituencies…</option>
              {repsConstituencies.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="block text-[11px] font-extrabold tracking-wider text-zinc-400 uppercase mb-1.5">State constituency</span>
            <select value={assemblyConstituency} onChange={(e) => setAssemblyConstituency(e.target.value)} className={selectClass} disabled={!state}>
              <option value="">All constituencies…</option>
              {assemblyConstituencies.map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid lg:grid-cols-[1fr_560px] gap-10 mt-4 items-start">
          {/* Step 2: pick your lineup */}
          <div>
            {loadError && (
              <div className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/10 p-5 text-center">
                <p className="font-bold text-white mb-1">Your ballot could not be loaded.</p>
                <p className="text-sm text-zinc-300 mb-4">
                  That is a loading problem on our side — not an empty ballot paper.
                  Check your connection and try again.
                </p>
                <button
                  onClick={() => setReloadKey(k => k + 1)}
                  className="px-4 py-2 bg-[#00b368] hover:bg-[#00c977] text-black text-xs font-extrabold rounded-lg transition-colors"
                >
                  Retry
                </button>
              </div>
            )}
            {renderRaceSection('presidential', presidential)}
            {state && !loading && (
              <>
                {renderRaceSection(
                  'governorship',
                  raceData.governorship || [],
                  `${state} has no governorship election in 2027 (off-cycle state) — the current governor's term runs beyond 2027.`
                )}
                {renderRaceSection('senate', inDistrict(raceData.senate, senateDistrict))}
                {renderRaceSection('reps', inDistrict(raceData.reps, repsConstituency))}
                {renderRaceSection(
                  'assembly',
                  inDistrict(raceData.assembly, assemblyConstituency),
                  state === 'Borno'
                    ? 'INEC has not yet published the Borno State Assembly final list — this section will appear when it does.'
                    : undefined
                )}
              </>
            )}
            {state && loading && <p className="text-sm text-zinc-400 mt-8">Loading candidates for {state}…</p>}
            {!state && (
              <p className="text-sm text-zinc-500 mt-8">Select your state above to see your Governor, Senate, Reps and Assembly candidates.</p>
            )}
          </div>

          {/* Step 3: the card */}
          <div className="lg:sticky lg:top-6">
            <h3 className="text-lg font-extrabold text-white font-display mb-3">Your ballot card</h3>
            {cardPicks.length === 0 ? (
              <div className="rounded-[28px] border border-dashed border-white/20 bg-white/[0.02] px-6 py-14 text-center">
                <p className="text-zinc-400 text-sm font-medium">
                  Tap a candidate in any race to start your lineup. Your shareable card appears here.
                </p>
              </div>
            ) : (
              <>
                <div className="[zoom:0.62] sm:[zoom:0.85] xl:[zoom:0.96]">
                  <BallotCard
                    ref={cardRef}
                    state={state}
                    senateDistrict={senateDistrict || undefined}
                    repsConstituency={repsConstituency || undefined}
                    assemblyConstituency={assemblyConstituency || undefined}
                    picks={cardPicks}
                  />
                </div>
                <div className="flex flex-wrap gap-2.5 mt-5">
                  <button
                    type="button"
                    onClick={handleShare}
                    disabled={busy}
                    className="px-5 py-3 rounded-xl bg-[#008751] hover:bg-[#00b368] disabled:opacity-50 text-white text-sm font-bold transition-all"
                  >
                    {busy ? 'Preparing…' : 'Share card'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownload}
                    disabled={busy}
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-white text-sm font-bold transition-all"
                  >
                    Download PNG
                  </button>
                  <a
                    href={whatsappShareUrl(shareText)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-sm font-bold transition-all"
                  >
                    Share text on WhatsApp
                  </a>
                </div>
                {notice && <p className="text-xs text-emerald-300 mt-3 font-medium">{notice}</p>}
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
