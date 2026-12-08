import { test } from "node:test";
import assert from "node:assert/strict";

import {
  castPollVote,
  type PollVoteRow,
  type PollVoteStore,
} from "../lib/polls/vote-logic";
import { createDosrClient } from "../lib/dosr/client";
import { accrueForPollVote, accrueForScorecardShared } from "../lib/dosr/hook";
import { accrueDosrEvent } from "../lib/dosr/claims";
import { FakeClaimsStore } from "./fakes";

const HASH = "a".repeat(64);
const HASH_B = "b".repeat(64);
const POLL = "poll-1";

interface StoredRow extends PollVoteRow {
  poll_id: string;
  anon_id: string;
  device_hash: string | null;
}

class FakeStore implements PollVoteStore {
  rows: StoredRow[] = [];
  counts = [0, 0, 0];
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

  async insertVote(input: {
    pollId: string;
    anonId: string;
    deviceHash: string | null;
    optionIndex: number;
  }) {
    const dupe = this.rows.some(
      (r) => r.poll_id === input.pollId && r.anon_id === input.anonId,
    );
    if (dupe) throw new Error("duplicate key value violates unique constraint");
    this.rows.push({
      id: `row-${++this.seq}`,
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

  async adjustOptionCount(_pollId: string, optionIndex: number, delta: number) {
    this.counts[optionIndex] += delta;
  }

  totalCounted() {
    return this.counts.reduce((a, b) => a + b, 0);
  }
}

function recordingAccrue(
  outcome: { accrued: boolean; code?: string } = { accrued: true },
) {
  const calls: { deviceHash: string; pollId: string }[] = [];
  const fn = async (input: { deviceHash: string; pollId: string }) => {
    calls.push(input);
    return outcome;
  };
  return { calls, fn };
}

test("first vote by a fingerprinted user accrues once and records the vote", async () => {
  const store = new FakeStore();
  const accrue = recordingAccrue();
  const result = await castPollVote(
    { store, accrue: accrue.fn },
    { pollId: POLL, anonId: "anon-1", optionIndex: 1, deviceHash: HASH },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrAccrued, true);
  assert.equal(accrue.calls.length, 1);
  assert.deepEqual(accrue.calls[0], { deviceHash: HASH, pollId: POLL });
  assert.equal(store.rows.length, 1);
  assert.equal(store.rows[0].device_hash, HASH);
  assert.deepEqual(store.counts, [0, 1, 0]);
});

test("repeat vote on the same option accrues nothing and moves nothing", async () => {
  const store = new FakeStore();
  const accrue = recordingAccrue();
  const deps = { store, accrue: accrue.fn };
  await castPollVote(deps, { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH });
  const again = await castPollVote(
    deps,
    { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH },
  );
  assert.equal(again.status, "unchanged");
  assert.equal(again.dosrAccrued, false);
  assert.equal(accrue.calls.length, 1);
  assert.deepEqual(store.counts, [1, 0, 0]);
});

test("changing a vote moves the count, keeps the total, and accrues nothing", async () => {
  const store = new FakeStore();
  const accrue = recordingAccrue();
  const deps = { store, accrue: accrue.fn };
  await castPollVote(deps, { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH });
  const totalBefore = store.totalCounted();
  const changed = await castPollVote(
    deps,
    { pollId: POLL, anonId: "anon-1", optionIndex: 2, deviceHash: HASH },
  );
  assert.equal(changed.status, "changed");
  assert.equal(changed.dosrAccrued, false);
  assert.equal(accrue.calls.length, 1, "vote change must not fire an accrual");
  assert.deepEqual(store.counts, [0, 0, 1]);
  assert.equal(store.totalCounted(), totalBefore);
  assert.equal(store.rows.length, 1);
  assert.equal(store.rows[0].option_index, 2);
});

test("a vote found by device hash can be changed even with a fresh anon_id", async () => {
  const store = new FakeStore();
  const accrue = recordingAccrue();
  const deps = { store, accrue: accrue.fn };
  await castPollVote(deps, { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH });
  const changed = await castPollVote(
    deps,
    { pollId: POLL, anonId: "anon-2", optionIndex: 1, deviceHash: HASH },
  );
  assert.equal(changed.status, "changed");
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [0, 1, 0]);
  assert.equal(accrue.calls.length, 1);
});

test("unverified user (no fingerprint) can vote but accrues nothing", async () => {
  const store = new FakeStore();
  const accrue = recordingAccrue();
  const result = await castPollVote(
    { store, accrue: accrue.fn },
    { pollId: POLL, anonId: "anon-9", optionIndex: 1 },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrAccrued, false);
  assert.equal(result.deviceHash, null);
  assert.equal(accrue.calls.length, 0);
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [0, 1, 0]);

  // A malformed/short fingerprint is treated the same way.
  const store2 = new FakeStore();
  const result2 = await castPollVote(
    { store: store2, accrue: accrue.fn },
    { pollId: POLL, anonId: "anon-10", optionIndex: 0, deviceHash: "deadbeef" },
  );
  assert.equal(result2.status, "created");
  assert.equal(result2.deviceHash, null);
  assert.equal(accrue.calls.length, 0);
});

test("accrual declined (cap): vote still succeeds, nothing accrued", async () => {
  const store = new FakeStore();
  const result = await castPollVote(
    {
      store,
      accrue: async () => ({ accrued: false, code: "cap_exceeded" }),
    },
    { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrAccrued, false);
  assert.equal(result.accrueOutcome?.code, "cap_exceeded");
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [1, 0, 0]);
});

test("accrual store throws: vote still records, nothing accrued", async () => {
  const store = new FakeStore();
  const result = await castPollVote(
    {
      store,
      accrue: async () => {
        throw new Error("db down");
      },
    },
    { pollId: POLL, anonId: "anon-1", optionIndex: 2, deviceHash: HASH_B },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrAccrued, false);
  assert.equal(result.accrueOutcome?.code, "store_error");
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [0, 0, 1]);
});

test("accrue hooks write pending claims (5 DOSR poll, 1 DOSR share), once each", async () => {
  const claims = new FakeClaimsStore();
  const first = await accrueForPollVote(HASH, POLL, claims);
  assert.equal(first.accrued, true);
  const dupe = await accrueForPollVote(HASH, POLL, claims);
  assert.equal(dupe.accrued, false);
  assert.equal(dupe.code, "already_accrued");

  const share = await accrueForScorecardShared(HASH, "some-official", claims);
  assert.equal(share.accrued, true);

  assert.equal(claims.claims.length, 2);
  const poll = claims.claims.find((c) => c.eventType === "poll_vote");
  const card = claims.claims.find((c) => c.eventType === "scorecard_share");
  assert.equal(poll?.amountDosr, 5);
  assert.equal(poll?.refId, POLL);
  assert.equal(poll?.status, "unclaimed");
  assert.equal(card?.amountDosr, 1);
  assert.equal(card?.refId, "some-official");
});

function fakeFetchResponse(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;
}

test("DOSR client is inert without a key: no fetch, not_configured outcome", async () => {
  let fetchCalled = false;
  const client = createDosrClient({
    base: "https://partner.example/v1",
    key: "",
    fetchFn: (async () => {
      fetchCalled = true;
      throw new Error("must not be called");
    }) as typeof fetch,
  });
  assert.equal(client.configured, false);
  const outcome = await client.earn({
    phone: "08030000000",
    platformUserId: "acct-1",
    eventType: "poll_vote",
    idempotencyKey: `claim:poll_vote:${POLL}:${HASH}`,
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "not_configured");
  assert.equal(fetchCalled, false);
  assert.equal(await client.balance(HASH), null);
});

test("claim earn request carries the account phone, account id and idempotency key", async () => {
  let seenBody: any = null;
  let seenKey: string | null = null;
  const client = createDosrClient({
    base: "https://partner.example/v1",
    key: "test-key",
    fetchFn: (async (_url: string, init: RequestInit) => {
      seenBody = JSON.parse(String(init.body));
      seenKey = (init.headers as Record<string, string>)["X-Platform-Key"];
      return new Response(
        JSON.stringify({ status: "credited", amount_dosr: "5", user_balance_dosr: "5" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch,
  });
  const outcome = await client.earn({
    phone: "08030000000",
    platformUserId: "acct-1",
    eventType: "poll_vote",
    idempotencyKey: `claim:poll_vote:${POLL}:${HASH}`,
    reference: POLL,
  });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.amountDosr, "5");
  assert.equal(seenKey, "test-key");
  assert.equal(seenBody.user_phone, "08030000000");
  assert.equal(seenBody.platform_user_id, "acct-1");
  assert.equal(seenBody.event_type, "poll_vote");
  assert.equal(seenBody.idempotency_key, `claim:poll_vote:${POLL}:${HASH}`);
  assert.equal(seenBody.reference, POLL);
});

test("balance returns null on 404 and the balance string on 200", async () => {
  const notFound = createDosrClient({
    base: "https://partner.example/v1",
    key: "test-key",
    fetchFn: fakeFetchResponse(404, { error: { code: "not_found" } }),
  });
  assert.equal(await notFound.balance(HASH), null);

  const found = createDosrClient({
    base: "https://partner.example/v1",
    key: "test-key",
    fetchFn: fakeFetchResponse(200, { balance_dosr: "7" }),
  });
  assert.equal(await found.balance(HASH), "7");
});

test("accrueDosrEvent enforces the poll_vote cap at 30 per device", async () => {
  const claims = new FakeClaimsStore();
  for (let i = 0; i < 30; i++) {
    const r = await accrueDosrEvent(claims, {
      deviceHash: HASH,
      eventType: "poll_vote",
      refId: `poll-${i}`,
    });
    assert.equal(r.accrued, true);
  }
  const over = await accrueDosrEvent(claims, {
    deviceHash: HASH,
    eventType: "poll_vote",
    refId: "poll-30",
  });
  assert.equal(over.accrued, false);
  assert.equal(over.code, "cap_exceeded");
  // Another device is unaffected.
  const other = await accrueDosrEvent(claims, {
    deviceHash: HASH_B,
    eventType: "poll_vote",
    refId: "poll-30",
  });
  assert.equal(other.accrued, true);
});
