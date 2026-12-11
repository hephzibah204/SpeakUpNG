import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(join(root, file), "utf8");
const json = (file: string) => JSON.parse(read(file));

test("INEC datasets: 15,045 total, Borno assembly unpublished, no blank rows", () => {
  const gov = json("lib/inec-2027/governorship.json");
  const sen = json("lib/inec-2027/senate.json");
  const reps = json("lib/inec-2027/reps.json");
  const asm = json("lib/inec-2027/assembly.json");
  const pres = read("lib/inec-2027-presidential.ts");
  const presCount = (pres.match(/party_code:/g) || []).length - 1; // interface field
  assert.equal(presCount + gov.length + sen.length + reps.length + asm.length, 15045);
  // Borno Assembly list is not published by INEC yet — must stay empty,
  // never filled with invented rows.
  assert.equal(asm.filter((r: any) => r.state === "Borno").length, 0);
  for (const rows of [gov, sen, reps, asm]) {
    for (const r of rows) {
      assert.ok(r.candidate_name && r.party_code && r.source_url, JSON.stringify(r));
    }
  }
});

test("bios: exactly the verified set, honest empty state for the rest", () => {
  const bios = json("lib/inec-2027/bios.json");
  const withBio = Object.values(bios).filter((v: any) => v.candidate).length;
  assert.equal(withBio, 436);
  const profile = read("app/candidate/[id]/page.tsx");
  assert.match(profile, /Evote has not verified a public biography/);
  assert.doesNotMatch(profile, /has not been published yet/);
  // Metadata must not promise a biography/manifesto that may not exist.
  assert.match(profile, /hasBio \? 'the verified biography'/);
  assert.match(profile, /hasManifesto \? 'the party platform'/);
});

test("manifestos: 7 verified party platforms, no provider name, no fake progress", () => {
  const lib = read("lib/party-manifestos.ts");
  for (const code of ["APC", "ADC", "NDC", "SDP", "APM", "AAC", "PRP"]) {
    assert.match(lib, new RegExp(`^  ${code}: \\{`, "m"));
  }
  const page = read("app/manifestos/page.tsx");
  assert.doesNotMatch(page, /Gemini|Google/);
  assert.doesNotMatch(page, /Micro-status simulation/);
  assert.match(page, /Published 2027 party platforms/);
  assert.match(page, /PARTY_MANIFESTOS_2027/);
  // Load failure is not an empty state.
  assert.match(page, /loadError/);
});

test("candidates directory: bounded render, carried tab, honest states", () => {
  const page = read("app/candidates/page.tsx");
  assert.match(page, /filtered\.slice\(0, visibleCount\)/);
  assert.match(page, /Show more candidates/);
  assert.match(page, /party_code\?\.toLowerCase\(\)\.includes\(q\)/);
  assert.match(page, /running_mate\?\.toLowerCase\(\)\.includes\(q\)/);
  assert.match(page, /params\.get\('tab'\)/); // round 2: tab+q read from one URLSearchParams
  assert.match(page, /AbortController/);
  assert.match(page, /could not be loaded/);
  assert.doesNotMatch(page, /Showing \{filtered\.length\} candidates/);
});

test("homepage: race cards carry their race; civic section appears once", () => {
  const home = read("app/page.tsx");
  assert.match(home, /href=\{`\/candidates\?tab=\$\{r\.tab\}`\}/);
  const directory = read("components/HomeDirectory.tsx");
  const occurrences =
    (home.match(/Civic insights and public briefings/g) || []).length +
    (directory.match(/Civic insights and public briefings/g) || []).length;
  assert.equal(occurrences, 1);
});

test("profile: back-link carries race; non-presidential manifesto labelled honestly", () => {
  const profile = read("app/candidate/[id]/page.tsx");
  assert.match(profile, /\/candidates\?tab=\$\{rec\.type\}/);
  assert.match(profile, /presidential platform/);
});
