import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(join(root, file), "utf8");
const json = (file: string) => JSON.parse(read(file));

test("candidates API: DB failure is an honest error, never 200-empty", () => {
  const route = read("app/api/election-candidates/route.ts");
  assert.doesNotMatch(route, /NextResponse\.json\(\{ candidates: \[\] \}\)/);
  assert.match(route, /503,\s*\n?\s*'candidates_unavailable'/);
  assert.match(route, /errorResponse\(400, 'invalid_type'/);
  assert.match(route, /errorResponse\(400, 'invalid_year'/);
  assert.match(route, /\{ error: \{ code, message \} \}/);
  // No internals/provider names in the user-facing message.
  assert.doesNotMatch(route, /message: '[^']*(postgres|supabase|sql|database)/i);
});

test("API consumers: every fetch checks ok and offers retry", () => {
  const directory = read("app/candidates/page.tsx");
  assert.match(directory, /if \(!res\.ok\) throw new Error/);
  assert.match(directory, /Retry/);
  const elections = read("app/elections/2027/page.tsx");
  assert.match(elections, /if \(!res\.ok\) throw new Error/);
  assert.match(elections, /This race could not be loaded/);
  assert.match(elections, /not an empty ballot/);
  const ballot = read("app/my-ballot/page.tsx");
  assert.match(ballot, /if \(!res\.ok\) throw new Error/);
  assert.doesNotMatch(ballot, /if \(!res\.ok\) return \[\]/);
  assert.match(ballot, /Your ballot could not be loaded/);
  assert.match(ballot, /Retry/);
});

test("Ekiti Irepodun/Ifelodun: two seats, clean names, ids unrenumbered", () => {
  const asm = json("lib/inec-2027/assembly.json");
  assert.equal(asm.length, 9802);
  const seatI = asm.filter((r: any) => r.state === "Ekiti" && r.district === "Irepodun/Ifelodun I");
  const seatII = asm.filter((r: any) => r.state === "Ekiti" && r.district === "Irepodun/Ifelodun II");
  assert.equal(seatI.length, 9);
  assert.equal(seatII.length, 10);
  assert.equal(asm.filter((r: any) => r.district === "Irepodun/Ifelodun").length, 0);
  // Same people at the same indexes as before the split (ids are
  // index-based; bios/profiles key on them).
  assert.equal(asm[3170].candidate_name, "Elebute Abiodun");
  assert.equal(asm[3179].candidate_name, "Ajayi Sunday");
  assert.equal(asm[3181].candidate_name, "Fayose Boluwatife Chukwuemeka");
  assert.equal(asm[3188].candidate_name, "Baderinwa Emmanuel Adebayo");
  // No bare roman-numeral bleed left in any candidate name, and no
  // seat+party duplicated anywhere in the four INEC datasets.
  for (const race of ["governorship", "senate", "reps", "assembly"]) {
    const rows = json(`lib/inec-2027/${race}.json`);
    const seen = new Set<string>();
    for (const r of rows) {
      assert.doesNotMatch(r.candidate_name, /\bIi\b/, `${race}: ${r.candidate_name}`);
      const key = `${r.state}|${r.district || ""}|${r.party_code}`;
      assert.ok(!seen.has(key), `duplicate seat+party ${key}`);
      seen.add(key);
    }
  }
  // Ekiti has its full 26 Assembly seats again.
  const ekitiSeats = new Set(asm.filter((r: any) => r.state === "Ekiti").map((r: any) => r.district));
  assert.equal(ekitiSeats.size, 26);
  // Parser guards against re-merging on the next INEC re-parse.
  const parser = read("scripts/inec-ingest/inec_ingest.py");
  assert.match(parser, /bleed = \[t for t in toks/);
});

test("share + canonical: profile share UI, canonical and Twitter metadata", () => {
  const profile = read("app/candidate/[id]/page.tsx");
  assert.match(profile, /alternates: \{ canonical \}/);
  assert.match(profile, /twitter: \{ card: 'summary'/);
  assert.match(profile, /<ShareProfile/);
  assert.match(profile, /url=\{`https:\/\/evote\.ng\/candidate\/\$\{rec\.id\}`\}/);
  const share = read("components/ShareProfile.tsx");
  assert.match(share, /navigator\.share/);
  assert.match(share, /api\.whatsapp\.com\/send/);
  assert.match(share, /twitter\.com\/intent\/tweet/);
  assert.match(share, /Copy link/);
  assert.doesNotMatch(share, /www\.evote\.ng/);
  // Share text must not promise a biography/platform most profiles lack.
  assert.match(share, /See the INEC record on Evote/);
  assert.doesNotMatch(share, /biography and party platform/);
  // One canonical host everywhere share links are built.
  for (const f of ["app/my-ballot/page.tsx", "app/my-ballot/layout.tsx", "components/ShareScoreCard.tsx"]) {
    assert.doesNotMatch(read(f), /www\.evote\.ng/, f);
  }
});

test("deep links: race tab and search survive refresh and sharing", () => {
  const directory = read("app/candidates/page.tsx");
  assert.match(directory, /params\.get\('q'\)/);
  assert.match(directory, /history\.replaceState/);
  assert.match(directory, /\/elections\/2027\?tab=\$\{tab\}/);
  const elections = read("app/elections/2027/page.tsx");
  assert.match(elections, /URLSearchParams\(window\.location\.search\)\.get\('tab'\)/);
  assert.match(elections, /history\.replaceState/);
  assert.match(elections, /elections\/2027\?tab=\$\{activeTab\}/);
  // Unknown tab values are rejected, not trusted.
  assert.match(elections, /\['presidential', 'governorship', 'senate', 'reps', 'assembly', 'lga'\]\.includes\(t\)/);
});

test("search empty-state recovery: clear, party chips, race-switch hint", () => {
  const directory = read("app/candidates/page.tsx");
  assert.match(directory, /Clear search and browse all/);
  assert.match(directory, /try a party code/);
  assert.match(directory, /different race/);
  const elections = read("app/elections/2027/page.tsx");
  assert.match(elections, /No constituency matches/);
});

test("adversarial: rapid switching aborted, huge lists bounded, seats state-keyed", () => {
  const elections = read("app/elections/2027/page.tsx");
  assert.match(elections, /new AbortController\(\)/);
  assert.match(elections, /controller\.abort\(\)/);
  assert.match(elections, /signal\?\.aborted/);
  // Assembly sidebar: search + 80-at-a-time, votes precomputed once.
  assert.match(elections, /visibleFilters/);
  assert.match(elections, /Show more constituencies/);
  assert.match(elections, /votesBySeat/);
  // Tudun Wada (Kano + Kaduna) must never merge: seat key is state+district.
  assert.match(elections, /function seatKey/);
  assert.match(elections, /Tudun Wada/);
  const asm = json("lib/inec-2027/assembly.json");
  const tudunStates = new Set(asm.filter((r: any) => r.district === "Tudun Wada").map((r: any) => r.state));
  assert.deepEqual([...tudunStates].sort(), ["Kaduna", "Kano"]);
  const ballot = read("app/my-ballot/page.tsx");
  assert.match(ballot, /controller\.abort\(\)/);
  const directory = read("app/candidates/page.tsx");
  assert.match(directory, /loading="lazy"/);
  assert.match(directory, /useMemo\(\(\) => candidates\.filter/);
});

test("unknown candidate slugs still 404; Borno and LGA untouched", () => {
  const profile = read("app/candidate/[id]/page.tsx");
  assert.match(profile, /if \(!rec\) notFound\(\)/);
  const asm = json("lib/inec-2027/assembly.json");
  assert.equal(asm.filter((r: any) => r.state === "Borno").length, 0);
  const ballot = read("app/my-ballot/page.tsx");
  assert.match(ballot, /INEC has not yet published the Borno State Assembly final list/);
});
