import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { queryFirst } from '@/lib/db';
import {
  getCandidateById,
  getRivals,
  seatLabel,
  RACE_ELECTION_DATE,
  RACE_LABELS,
  CandidateRecord,
} from '@/lib/candidate-profile';
import { getTicketBios, PersonBio } from '@/lib/candidate-bios';
import { getPartyManifesto } from '@/lib/party-manifestos';
import { CandidateAvatar } from '@/components/CandidateAvatar';
import PartyFlag from '@/components/PartyFlag';
import { ShareProfile } from '@/components/ShareProfile';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const rec = getCandidateById(id);
  if (!rec) return { title: 'Candidate not found' };
  const title = `${rec.candidate_name} — ${seatLabel(rec)} (${rec.party_code})`;
  const hasBio = !!getTicketBios(rec.id).candidate;
  const hasManifesto = !!getPartyManifesto(rec.party_code);
  const extras = [
    hasBio ? 'the verified biography' : null,
    hasManifesto ? 'the party platform' : null,
    'the full INEC record',
  ].filter(Boolean).join(', ');
  const description = `${rec.candidate_name} is the ${rec.party} candidate for ${seatLabel(
    rec
  )} in the 2027 elections. Read ${extras} before you vote.`;
  const canonical = `https://evote.ng/candidate/${rec.id}`;
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'profile' },
    twitter: { card: 'summary', title, description },
  };
}

/** If this candidate currently holds office, link to their Evote record. */
async function findOfficialSlug(rec: CandidateRecord): Promise<string | null> {
  const variants = [
    rec.candidate_name,
    rec.candidate_name.split(' ').reverse().join(' '),
  ];
  for (const name of variants) {
    try {
      const row = await queryFirst<{ slug: string }>(
        'SELECT slug FROM officials WHERE LOWER(full_name) = LOWER(?) LIMIT 1',
        [name]
      );
      if (row?.slug) return row.slug;
    } catch {
      return null;
    }
  }
  return null;
}

function BioBlock({ name, bio }: { name: string; bio?: PersonBio | null }) {
  if (!bio) return null;
  return (
    <div>
      <p className="text-ink-2 leading-[1.85]">{bio.text}</p>
      <p className="text-xs text-muted mt-3">
        Biography from{' '}
        <a
          href={bio.source_url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-accent-light hover:underline"
        >
          Wikipedia — “{bio.wiki_title}”
        </a>
        , verified against the INEC final list. Wikipedia is community-edited; the candidacy
        facts on this page come from INEC.
      </p>
    </div>
  );
}

export default async function CandidateProfilePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const rec = getCandidateById(id);
  if (!rec) notFound();

  const bios = getTicketBios(rec.id);
  const manifesto = getPartyManifesto(rec.party_code);
  const rivals = getRivals(rec);
  const officialSlug = await findOfficialSlug(rec);
  const hasAnyBio = !!bios.candidate || !!bios.running_mate;

  const facts: Array<[string, string]> = [
    ['Party', `${rec.party} (${rec.party_code})`],
    ['Seat', seatLabel(rec)],
    ['Election day', RACE_ELECTION_DATE[rec.type]],
  ];
  if (rec.age != null) facts.push(['Age on the INEC list', String(rec.age)]);
  if (rec.gender) facts.push(['Gender', rec.gender === 'M' ? 'Male' : rec.gender === 'F' ? 'Female' : rec.gender]);
  if (rec.running_mate) facts.push(['Running mate', rec.running_mate]);

  return (
    <div className="min-h-screen bg-paper text-ink">
      <div className="max-w-3xl mx-auto px-4 py-8">
        <Link href={`/candidates?tab=${rec.type}`} className="text-sm text-accent-light hover:underline font-semibold">
          ← All 2027 candidates
        </Link>

        <div className="flex items-start gap-4 mt-6">
          <CandidateAvatar
            name={rec.candidate_name}
            party={rec.party}
            partyCode={rec.party_code}
            className="w-24 h-24 text-3xl"
          />
          <div className="min-w-0">
            <h1 className="text-3xl md:text-4xl font-extrabold leading-tight font-display">
              {rec.candidate_name}
            </h1>
            <div className="flex items-center gap-2 mt-2 text-muted">
              <PartyFlag party={rec.party} partyCode={rec.party_code} size="sm" />
              <span className="font-semibold text-ink-2">{rec.party}</span>
            </div>
            <p className="text-muted mt-1">
              Candidate for {seatLabel(rec)} · Election day: {RACE_ELECTION_DATE[rec.type]}
            </p>
          </div>
        </div>


        <ShareProfile
          candidateName={rec.candidate_name}
          seat={seatLabel(rec)}
          partyCode={rec.party_code}
          url={`https://evote.ng/candidate/${rec.id}`}
        />

        <div className="flex flex-wrap gap-3 mt-6">
          <Link
            href="/my-ballot"
            className="bg-accent text-white font-bold px-5 py-2.5 rounded-xl hover:opacity-90 transition-opacity"
          >
            Build your ballot
          </Link>
          {officialSlug && (
            <Link
              href={`/official/${officialSlug}`}
              className="bg-paper-2 border border-rule font-bold px-5 py-2.5 rounded-xl hover:border-accent transition-colors"
            >
              See their record in office & rate them
            </Link>
          )}
        </div>

        <section className="bg-paper-2 border border-rule rounded-2xl p-5 mt-8">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted mb-3">
            The confirmed record (INEC final list)
          </h2>
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
            {facts.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 border-b border-rule/60 pb-2">
                <dt className="text-muted text-sm">{k}</dt>
                <dd className="font-semibold text-sm text-right">{v}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs text-muted mt-3">
            Source:{' '}
            <a
              href={rec.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-accent-light hover:underline"
            >
              INEC final list of candidates (PDF)
            </a>
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-extrabold font-display mb-4">
            About {rec.candidate_name}
          </h2>
          {bios.candidate ? (
            <BioBlock name={rec.candidate_name} bio={bios.candidate} />
          ) : (
            <p className="text-ink-2 leading-[1.85]">
              Evote has not verified a public biography for {rec.candidate_name} yet — we do
              not invent life stories, so this section stays empty until a reliable source
              can be checked against the INEC record. What is confirmed is the INEC record above: the party, the seat and
              the election date are facts you can rely on.
            </p>
          )}

          {rec.running_mate && (
            <div className="mt-8">
              <h3 className="text-xl font-extrabold font-display mb-3">
                Running mate: {rec.running_mate}
              </h3>
              {bios.running_mate ? (
                <BioBlock name={rec.running_mate} bio={bios.running_mate} />
              ) : (
                <p className="text-ink-2 leading-relaxed">
                  Evote has not verified a public biography for {rec.running_mate} yet.
                </p>
              )}
            </div>
          )}
          {!hasAnyBio && <span className="hidden" />}
        </section>

        <section className="mt-10">
          <h2 className="text-2xl font-extrabold font-display mb-4">Manifesto & platform</h2>
          {manifesto ? (
            <div className="bg-paper-2 border border-rule rounded-2xl p-5">
              <div className="font-bold">
                {rec.party} 2027 {rec.type === 'presidential' ? 'platform' : 'presidential platform'}: {manifesto.title}
              </div>
              <p className="text-ink-2 leading-relaxed mt-2">{manifesto.note}</p>
              {manifesto.points.length > 0 && (
                <div className="mt-4">
                  <div className="text-sm font-bold uppercase tracking-wider text-muted mb-2">
                    The headline pledges
                  </div>
                  <ul className="space-y-2">
                    {manifesto.points.map((pt) => (
                      <li key={pt} className="flex gap-2 text-ink-2 leading-relaxed">
                        <span aria-hidden="true" className="text-accent-light font-bold">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs text-muted mt-3">
                    Pledges as reported by the source below — Evote’s summary, in the campaign’s
                    own terms. Judge them against the candidate’s record.
                  </p>
                </div>
              )}
              <a
                href={manifesto.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block mt-3 text-accent-light font-semibold hover:underline"
              >
                {manifesto.kind === 'document' ? 'Read the manifesto →' : 'Read the unveiling report →'}
              </a>
            </div>
          ) : (
            <p className="text-ink-2 leading-[1.85]">
              {rec.party} has not published a 2027 manifesto document that Evote can verify, and{' '}
              {rec.candidate_name}{' '}
              has not published a personal manifesto we can link to. When one
              is published, it will appear here. Until then, judge this candidacy by the
              candidate&apos;s record and the party&apos;s past performance — not by promises
              nobody has written down.
            </p>
          )}
        </section>

        {rivals.length > 0 && (
          <section className="mt-10">
            <h2 className="text-2xl font-extrabold font-display mb-4">
              Also contesting this seat ({rivals.length})
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {rivals.map((r) => (
                <Link
                  key={r.id}
                  href={`/candidate/${r.id}`}
                  className="flex items-center gap-3 bg-paper-2 border border-rule rounded-2xl p-3 hover:border-accent transition-colors"
                >
                  <CandidateAvatar
                    name={r.candidate_name}
                    party={r.party}
                    partyCode={r.party_code}
                    className="w-11 h-11"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-sm truncate">{r.candidate_name}</div>
                    <div className="text-xs text-muted">
                      {r.party} ({r.party_code})
                    </div>
                  </div>
                </Link>
              ))}
            </div>
            <p className="text-xs text-muted mt-3">
              Comparing everyone on your ballot paper is the whole point — read each profile
              before you decide. {RACE_LABELS[rec.type]} election: {RACE_ELECTION_DATE[rec.type]}.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}
