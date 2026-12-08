import { test } from "node:test";
import assert from "node:assert/strict";

import { castPollVote, type PollVoteStore, type PollVoteRow } from "../lib/polls/vote-logic";
import {
  accrueDosrEvent,
  claimDosrAccruals,
  dosrClaimIdempotencyKey,
  getUnclaimedSummary,
  type ClaimEarnFn,
} from "../lib/dosr/claims";
import { FakeClaimsStore } from "./fakes";

const HASH = "c".repeat(64);
const PHONE = "08030000000";
const ACCOUNT_A = "acct-a";
const ACCOUNT_B = "acct-b";

/**
 * A fake partner API earn: records every call, credits each
 * idempotency key at most once (the partner's own dedupe), and
 * can be told to fail for specific refs on specific attempts.
 */
function fakePartner(failRefs: Set<string> = new Set()) {
  const calls: Parameters<ClaimEarnFn>[0][] = [];
  const creditedKeys = new Map<string, number>(); // idempotency key -> DOSR credited
  const earn: ClaimEarnFn = async (input) => {
    calls.push(input);
    if (input.reference && failRefs.has(input.reference)) {
      return { ok: false, code: "network_error", message: "simulated outage" };
    }
    if (!creditedKeys.has(input.idempotencyKey)) {
      creditedKeys.set(input.idempotencyKey, input.eventType === "poll_vote" ? 5 : 1);
    }
    return { ok: true };
  };
  const totalCredited = () =>
    [...creditedKeys.values()].reduce((a, b) => a + b, 0);
  return { calls, earn, creditedKeys, totalCredited };
}

class FakeVoteStore implements PollVoteStore {
  rows: (PollVoteRow & { poll_id: string; anon_id: string; device_hash: string | null })[] = [];
  private seq = 0;
  async findVote(pollId: string, identity: { anonId: string; deviceHash: string | null }) {
    if (identity.deviceHash) {
      const byDevice = this.rows.find(
        (r) => r.poll_id === pollId && r.device_hash === identity.deviceHash,
      );
      if (byDevice) return byDevice;
    }
    return this.rows.find((r) => r.poll_id === pollId && r.anon_id === identity.anonId);
  }
  async insertVote(input: { pollId: string; anonId: string; deviceHash: string | null; optionIndex: number }) {
    this.rows.push({
      id: `v-${++this.seq}`,
      poll_id: input.pollId,
      anon_id: input.anonId,
      device_hash: input.deviceHash,
      option_index: input.optionIndex,
    });
  }
  async updateVote(id: string, optionIndex: number, deviceHash: string | null) {
    const row = this.rows.find((r) => r.id === id);
    assert.ok(row);
    row.option_index = optionIndex;
    row.device_hash = row.device_hash ?? deviceHash;
  }
  async adjustOptionCount() {}
}

test("anonymous vote accrues a claim and credits nothing", async () => {
  const claims = new FakeClaimsStore();
  const partner = fakePartner();
  const votes = new FakeVoteStore();

  const result = await castPollVote(
    {
      store: votes,
      accrue: ({ deviceHash, pollId }) =>
        accrueDosrEvent(claims, { deviceHash, eventType: "poll_vote", refId: pollId }),
    },
    { pollId: "poll-1", anonId: "anon-1", optionIndex: 0, deviceHash: HASH },
  );

  assert.equal(result.status, "created");
  assert.equal(result.dosrAccrued, true);
  assert.equal(partner.calls.length, 0, "no partner earn may fire at vote time");
  const summary = await getUnclaimedSummary(claims, HASH);
  assert.equal(summary.count, 1);
  assert.equal(summary.totalDosr, 5);
  assert.equal(summary.events[0].status, "unclaimed");
});

test("claim credits the full accrued total exactly once", async () => {
  const claims = new FakeClaimsStore();
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-1" });
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-2" });
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "scorecard_share", refId: "card-1" });

  const partner = fakePartner();
  const result = await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_A,
    phone: PHONE,
  });

  assert.equal(result.claimedCount, 3);
  assert.equal(result.claimedDosr, 11);
  assert.equal(result.remainingCount, 0);
  assert.equal(result.remainingDosr, 0);
  assert.equal(partner.calls.length, 3);
  assert.equal(partner.totalCredited(), 11);
  for (const call of partner.calls) {
    assert.equal(call.phone, PHONE);
    assert.equal(call.platformUserId, ACCOUNT_A);
  }
  assert.ok(
    claims.claims.every((c) => c.status === "claimed" && c.claimedBy === ACCOUNT_A),
  );

  // A second claim (double-click, retry) credits nothing more.
  const again = await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_A,
    phone: PHONE,
  });
  assert.equal(again.claimedCount, 0);
  assert.equal(partner.calls.length, 3);
  assert.equal(partner.totalCredited(), 11);
});

test("a second account on the same device finds nothing to claim after the first claims", async () => {
  const claims = new FakeClaimsStore();
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-1" });

  const partner = fakePartner();
  await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_A,
    phone: PHONE,
  });

  const summary = await getUnclaimedSummary(claims, HASH);
  assert.equal(summary.count, 0);
  assert.equal(summary.totalDosr, 0);

  const forB = await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_B,
    phone: "08039999999",
  });
  assert.equal(forB.claimedCount, 0);
  assert.equal(partner.calls.length, 1, "only the first account's claim reached the partner API");
});

test("a failed earn mid-claim leaves the rest claimable; retry completes without double-crediting", async () => {
  const claims = new FakeClaimsStore();
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-1" });
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-2" });
  await accrueDosrEvent(claims, { deviceHash: HASH, eventType: "scorecard_share", refId: "card-1" });

  const failRefs = new Set(["poll-2"]);
  const partner = fakePartner(failRefs);

  const first = await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_A,
    phone: PHONE,
  });
  assert.equal(first.claimedCount, 2);
  assert.equal(first.claimedDosr, 6); // poll-1 (5) + card-1 (1)
  assert.equal(first.remainingCount, 1);
  assert.equal(first.remainingDosr, 5);
  assert.equal(first.failures.length, 1);
  assert.equal(first.failures[0].refId, "poll-2");

  const poll2Key = dosrClaimIdempotencyKey({
    eventType: "poll_vote",
    refId: "poll-2",
    deviceHash: HASH,
  });
  const firstAttemptKey = partner.calls.find((c) => c.reference === "poll-2")?.idempotencyKey;
  assert.equal(firstAttemptKey, poll2Key);

  failRefs.clear();
  const retry = await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_A,
    phone: PHONE,
  });
  assert.equal(retry.claimedCount, 1);
  assert.equal(retry.claimedDosr, 5);
  assert.equal(retry.remainingCount, 0);

  const retryKey = partner.calls.filter((c) => c.reference === "poll-2").at(-1)?.idempotencyKey;
  assert.equal(retryKey, poll2Key, "the retry must replay the same idempotency key");
  assert.equal(partner.totalCredited(), 11, "each event credited exactly once across attempts");
  assert.equal(partner.creditedKeys.size, 3);
});

test("caps hold across accrual + claim: claiming does not reopen earning room", async () => {
  const claims = new FakeClaimsStore();
  for (let i = 0; i < 30; i++) {
    const r = await accrueDosrEvent(claims, {
      deviceHash: HASH,
      eventType: "poll_vote",
      refId: `poll-${i}`,
    });
    assert.equal(r.accrued, true);
  }
  const partner = fakePartner();
  const claimed = await claimDosrAccruals(claims, partner.earn, {
    deviceHash: HASH,
    accountId: ACCOUNT_A,
    phone: PHONE,
  });
  assert.equal(claimed.claimedCount, 30);
  assert.equal(claimed.claimedDosr, 150);

  const over = await accrueDosrEvent(claims, {
    deviceHash: HASH,
    eventType: "poll_vote",
    refId: "poll-31",
  });
  assert.equal(over.accrued, false);
  assert.equal(over.code, "cap_exceeded");
});

test("scorecard_share cap is 20 per device across accrual and claim", async () => {
  const claims = new FakeClaimsStore();
  for (let i = 0; i < 20; i++) {
    const r = await accrueDosrEvent(claims, {
      deviceHash: HASH,
      eventType: "scorecard_share",
      refId: `card-${i}`,
    });
    assert.equal(r.accrued, true);
  }
  const over = await accrueDosrEvent(claims, {
    deviceHash: HASH,
    eventType: "scorecard_share",
    refId: "card-21",
  });
  assert.equal(over.accrued, false);
  assert.equal(over.code, "cap_exceeded");
});
