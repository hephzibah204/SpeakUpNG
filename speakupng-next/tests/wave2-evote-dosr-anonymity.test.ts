import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

test("homepage: Vote & Earn strip states 5 DOSR first vote per poll", () => {
  const page = read("app/page.tsx");
  assert.match(page, /Vote &amp; Earn/);
  assert.match(page, /DOSR_EVENT_AMOUNTS\.poll_vote/);
  assert.match(page, /first vote in each poll/);
  assert.match(page, /change your vote at any time/);
  assert.match(page, /href="\/polls"/);
  assert.match(page, /href="\/dashboard"/);
  // No naira pricing of DOSR, no free-service framing on the strip.
  assert.doesNotMatch(page, /₦50/);
});

test("anonymity copy split: votes anonymous, DOSR claim optional + phone-bound", () => {
  const page = read("app/page.tsx");
  assert.match(page, /Ratings and poll votes are anonymous/);
  assert.match(page, /Claiming your DOSR is optional and separate/);
  assert.match(page, /never attached to how you voted/);

  const footer = read("components/Footer.tsx");
  assert.doesNotMatch(footer, /100% anonymous/);
  assert.doesNotMatch(footer, /No personal data collected/);
  assert.match(footer, /Claiming DOSR is optional and uses your phone number/);

  const privacy = read("app/privacy/page.tsx");
  assert.match(privacy, /claim DOSR you have earned/);
  assert.match(privacy, /never attached to how you voted or rated/);

  const modal = read("components/RatingModal.tsx");
  assert.doesNotMatch(modal, /100% anonymous/);
  assert.match(modal, /no name or phone number is attached to it/);
});

test("homepage directory: no false empty state at first paint", () => {
  const dir = read("components/HomeDirectory.tsx");
  assert.match(dir, /bestLoaded/);
  assert.match(dir, /Loading rated entries…/);
  assert.match(dir, /Promise\.allSettled/);
  assert.match(dir, /Loading officials…/);
  // The honest empty state still exists, gated behind the load.
  assert.match(dir, /!bestLoaded \? \(/);
  assert.match(dir, /No rated entries recorded yet\./);
});

test("login route: malformed bodies are 400/413, never 500", () => {
  const route = read("app/api/account/login/route.ts");
  assert.match(route, /request\.json\(\)\.catch\(\(\) => null\)/);
  assert.match(route, /status: 413/);
  assert.match(route, /typeof phone !== 'string'/);
  assert.match(route, /status: 400/);
});
