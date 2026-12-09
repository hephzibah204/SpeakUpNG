import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import {
  accrueForElectionVote,
  election2027RaceRefId,
  ELECTION_2027_PRESIDENTIAL_REF_ID,
} from "../lib/dosr/hook";
import type { DosrClaimsStore } from "../lib/dosr/claims";
import { FakeClaimsStore } from "./fakes";

const HASH = "c".repeat(64);
const HASH_B = "e".repeat(64);

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (file: string) => readFileSync(join(root, file), "utf8");

test("2027 ref ids: presidential constant, races keyed by tier + race slug", () => {
  assert.equal(ELECTION_2027_PRESIDENTIAL_REF_ID, "2027:presidential");
  // Governorship keys on the state.
  assert.equal(election2027RaceRefId("governorship", "Oyo"), "2027:governorship:oyo");
  assert.equal(election2027RaceRefId("governorship", "Lagos"), "2027:governorship:lagos");
  // Other tiers key on the district the client keys the vote by.
  assert.equal(election2027RaceRefId("senate", "Lagos Central"), "2027:senate:lagos-central");
  assert.equal(
    election2027RaceRefId("reps", "Surulere I Federal Constituency"),
    "2027:reps:surulere-i-federal-constituency",
  );
  // Deterministic: casing/spacing variants of the same race agree.
  assert.equal(
    election2027RaceRefId("senate", "lagos  central"),
    election2027RaceRefId("senate", "Lagos Central"),
  );
});

test("presidential vote: first vote accrues once (5 DOSR poll_vote), repeat accrues nothing", async () => {
  const claims = new FakeClaimsStore();
  const first = await accrueForElectionVote(HASH, ELECTION_2027_PRESIDENTIAL_REF_ID, claims);
  assert.equal(first, true);
  assert.equal(claims.claims.length, 1);
  const claim = claims.claims[0];
  assert.equal(claim.eventType, "poll_vote");
  assert.equal(claim.amountDosr, 5);
  assert.equal(claim.refId, "2027:presidential");
  assert.equal(claim.status, "unclaimed");

  // Same device votes (or changes its vote) again: no second accrual.
  const repeat = await accrueForElectionVote(HASH, ELECTION_2027_PRESIDENTIAL_REF_ID, claims);
  assert.equal(repeat, false);
  assert.equal(claims.claims.length, 1);

  // A different device accrues its own.
  const other = await accrueForElectionVote(HASH_B, ELECTION_2027_PRESIDENTIAL_REF_ID, claims);
  assert.equal(other, true);
  assert.equal(claims.claims.length, 2);
});

test("race votes: each race accrues separately per device, the same race only once", async () => {
  const claims = new FakeClaimsStore();
  const gov = election2027RaceRefId("governorship", "Oyo");
  const senate = election2027RaceRefId("senate", "Oyo Central");

  assert.equal(await accrueForElectionVote(HASH, gov, claims), true);
  assert.equal(await accrueForElectionVote(HASH, senate, claims), true);
  assert.equal(claims.claims.length, 2);
  assert.deepEqual(
    claims.claims.map((c) => c.refId).sort(),
    ["2027:governorship:oyo", "2027:senate:oyo-central"],
  );
  assert.ok(claims.claims.every((c) => c.eventType === "poll_vote" && c.amountDosr === 5));

  // Voting again in the same governorship race accrues nothing new.
  assert.equal(await accrueForElectionVote(HASH, gov, claims), false);
  assert.equal(claims.claims.length, 2);

  // A different state's governorship is a different race.
  const govLagos = election2027RaceRefId("governorship", "Lagos");
  assert.equal(await accrueForElectionVote(HASH, govLagos, claims), true);
  assert.equal(claims.claims.length, 3);
});

test("accrual store failure: no accrual, no throw — the vote still succeeds", async () => {
  const throwingStore: DosrClaimsStore = {
    async insertClaim() {
      throw new Error("db down");
    },
    async countByDeviceAndType() {
      throw new Error("db down");
    },
    async listUnclaimed() {
      return [];
    },
    async markClaimed() {},
  };
  const result = await accrueForElectionVote(HASH, ELECTION_2027_PRESIDENTIAL_REF_ID, throwingStore);
  assert.equal(result, false);
});

test("no fingerprint (or a malformed one) accrues nothing", async () => {
  const claims = new FakeClaimsStore();
  assert.equal(await accrueForElectionVote(undefined, ELECTION_2027_PRESIDENTIAL_REF_ID, claims), false);
  assert.equal(await accrueForElectionVote(null, ELECTION_2027_PRESIDENTIAL_REF_ID, claims), false);
  assert.equal(await accrueForElectionVote("", ELECTION_2027_PRESIDENTIAL_REF_ID, claims), false);
  assert.equal(await accrueForElectionVote("deadbeef", ELECTION_2027_PRESIDENTIAL_REF_ID, claims), false);
  assert.equal(claims.claims.length, 0);
});

test("election routes report dosr_accrued and accrue through the shared hook", () => {
  const presidential = read("app/api/elections/2027/route.ts");
  assert.match(presidential, /accrueForElectionVote/);
  assert.match(presidential, /ELECTION_2027_PRESIDENTIAL_REF_ID/);
  assert.match(presidential, /dosr_accrued/);

  const race = read("app/api/elections/2027/race/route.ts");
  assert.match(race, /accrueForElectionVote/);
  assert.match(race, /election2027RaceRefId/);
  assert.match(race, /dosr_accrued/);
});

test("vote modal: the earn block renders only when the vote accrued", () => {
  const page = read("app/elections/2027/page.tsx");

  // Both submit handlers thread the response flag into the modal state.
  const threaded = page.match(/dosr_accrued/g) ?? [];
  assert.ok(threaded.length >= 2, "both vote handlers must read dosr_accrued");
  assert.match(page, /dosrAccrued: Boolean\(data\?\.dosr_accrued\)/);

  // The earn block is gated on the flag — flag false, no block, no claim.
  assert.match(page, /shareModal\.dosrAccrued && \(/);
  assert.match(page, /Claim your DOSR/);
  assert.match(page, /DOSR_LAUNCH_LINE/);
  assert.match(page, /href="\/dashboard"/);

  // The block makes no naira or price promises.
  const earnBlock = page.slice(page.indexOf("shareModal.dosrAccrued"));
  const blockEnd = earnBlock.indexOf("Mobilize Your Community");
  const block = earnBlock.slice(0, blockEnd === -1 ? undefined : blockEnd);
  assert.ok(!/₦|naira|price|worth/i.test(block), "earn block must not promise value");
});
