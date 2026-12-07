import { test } from "node:test";
import assert from "node:assert/strict";

import {
  castPollVote,
  type PollVoteRow,
  type PollVoteStore,
} from "../lib/polls/vote-logic";
import { createDosrClient } from "../lib/dosr/client";
import { earnForPollVote, earnForScorecardShared } from "../lib/dosr/hook";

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

function recordingEarn(outcome: { ok: boolean; code?: string } = { ok: true }) {
  const calls: { deviceHash: string; pollId: string }[] = [];
  const fn = async (input: { deviceHash: string; pollId: string }) => {
    calls.push(input);
    return outcome;
  };
  return { calls, fn };
}

test("first vote by a fingerprinted user earns once and records the vote", async () => {
  const store = new FakeStore();
  const earn = recordingEarn();
  const result = await castPollVote(
    { store, earn: earn.fn },
    { pollId: POLL, anonId: "anon-1", optionIndex: 1, deviceHash: HASH },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrEarned, true);
  assert.equal(earn.calls.length, 1);
  assert.deepEqual(earn.calls[0], { deviceHash: HASH, pollId: POLL });
  assert.equal(store.rows.length, 1);
  assert.equal(store.rows[0].device_hash, HASH);
  assert.deepEqual(store.counts, [0, 1, 0]);
});

test("repeat vote on the same option earns nothing and moves nothing", async () => {
  const store = new FakeStore();
  const earn = recordingEarn();
  const deps = { store, earn: earn.fn };
  await castPollVote(deps, { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH });
  const again = await castPollVote(
    deps,
    { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH },
  );
  assert.equal(again.status, "unchanged");
  assert.equal(again.dosrEarned, false);
  assert.equal(earn.calls.length, 1);
  assert.deepEqual(store.counts, [1, 0, 0]);
});

test("changing a vote moves the count, keeps the total, and earns nothing", async () => {
  const store = new FakeStore();
  const earn = recordingEarn();
  const deps = { store, earn: earn.fn };
  await castPollVote(deps, { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH });
  const totalBefore = store.totalCounted();
  const changed = await castPollVote(
    deps,
    { pollId: POLL, anonId: "anon-1", optionIndex: 2, deviceHash: HASH },
  );
  assert.equal(changed.status, "changed");
  assert.equal(changed.dosrEarned, false);
  assert.equal(earn.calls.length, 1, "vote change must not fire an earn");
  assert.deepEqual(store.counts, [0, 0, 1]);
  assert.equal(store.totalCounted(), totalBefore);
  assert.equal(store.rows.length, 1);
  assert.equal(store.rows[0].option_index, 2);
});

test("a vote found by device hash can be changed even with a fresh anon_id", async () => {
  const store = new FakeStore();
  const earn = recordingEarn();
  const deps = { store, earn: earn.fn };
  await castPollVote(deps, { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH });
  const changed = await castPollVote(
    deps,
    { pollId: POLL, anonId: "anon-2", optionIndex: 1, deviceHash: HASH },
  );
  assert.equal(changed.status, "changed");
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [0, 1, 0]);
  assert.equal(earn.calls.length, 1);
});

test("unverified user (no fingerprint) can vote but earns nothing", async () => {
  const store = new FakeStore();
  const earn = recordingEarn();
  const result = await castPollVote(
    { store, earn: earn.fn },
    { pollId: POLL, anonId: "anon-9", optionIndex: 1 },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrEarned, false);
  assert.equal(result.deviceHash, null);
  assert.equal(earn.calls.length, 0);
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [0, 1, 0]);

  // A malformed/short fingerprint is treated the same way.
  const store2 = new FakeStore();
  const result2 = await castPollVote(
    { store: store2, earn: earn.fn },
    { pollId: POLL, anonId: "anon-10", optionIndex: 0, deviceHash: "deadbeef" },
  );
  assert.equal(result2.status, "created");
  assert.equal(result2.deviceHash, null);
  assert.equal(earn.calls.length, 0);
});

function fakeFetchResponse(status: number, body: unknown): typeof fetch {
  return (async () =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    })) as typeof fetch;
}

test("cap behaviour: partner API 422 cap error — vote still succeeds, no earn", async () => {
  const client = createDosrClient({
    base: "https://partner.example/v1",
    key: "test-key",
    fetchFn: fakeFetchResponse(422, {
      error: { code: "cap_exceeded", message: "Epoch cap reached." },
    }),
  });
  const store = new FakeStore();
  const result = await castPollVote(
    {
      store,
      earn: ({ deviceHash, pollId }) =>
        earnForPollVote(deviceHash, pollId, (e) => client.earn(e)),
    },
    { pollId: POLL, anonId: "anon-1", optionIndex: 0, deviceHash: HASH },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrEarned, false);
  assert.equal(result.earnOutcome?.code, "cap_exceeded");
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [1, 0, 0]);
});

test("DOSR down: fetch rejects — vote still records, no earn", async () => {
  const client = createDosrClient({
    base: "https://partner.example/v1",
    key: "test-key",
    fetchFn: (async () => {
      throw new Error("connection refused");
    }) as typeof fetch,
  });
  const store = new FakeStore();
  const result = await castPollVote(
    {
      store,
      earn: ({ deviceHash, pollId }) =>
        earnForPollVote(deviceHash, pollId, (e) => client.earn(e)),
    },
    { pollId: POLL, anonId: "anon-1", optionIndex: 2, deviceHash: HASH_B },
  );
  assert.equal(result.status, "created");
  assert.equal(result.dosrEarned, false);
  assert.equal(result.earnOutcome?.code, "network_error");
  assert.equal(store.rows.length, 1);
  assert.deepEqual(store.counts, [0, 0, 1]);
});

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
    identity: HASH,
    eventType: "poll_vote",
    idempotencyKey: `${POLL}:${HASH}`,
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.code, "not_configured");
  assert.equal(fetchCalled, false);
  assert.equal(await client.balance(HASH), null);
});

test("earn request carries the pre-hashed identity and idempotency key", async () => {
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
  const outcome = await earnForPollVote(HASH, POLL, (e) => client.earn(e));
  assert.equal(outcome.ok, true);
  assert.equal(outcome.amountDosr, "5");
  assert.equal(seenKey, "test-key");
  assert.equal(seenBody.user_phone, HASH);
  assert.equal(seenBody.platform_user_id, HASH);
  assert.equal(seenBody.event_type, "poll_vote");
  assert.equal(seenBody.idempotency_key, `${POLL}:${HASH}`);
});

test("scorecard_shared hook uses event scorecard_shared and `${deviceHash}:${cardId}` key", async () => {
  const seen: any[] = [];
  const outcome = await earnForScorecardShared(HASH, "some-official", async (e) => {
    seen.push(e);
    return { ok: true };
  });
  assert.equal(outcome.ok, true);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].eventType, "scorecard_shared");
  assert.equal(seen[0].idempotencyKey, `${HASH}:some-official`);
  assert.equal(seen[0].identity, HASH);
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
