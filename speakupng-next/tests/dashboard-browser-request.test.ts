import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

import { buildDashboardData, type DashboardDeps } from "../lib/dashboard-data";
import { deviceVotesQuery } from "../lib/polls/vote-logic";
import type { DeviceVoteRow } from "../lib/polls/vote-store";
import { DOSR_EVENT_AMOUNTS } from "../lib/dosr/rules";
import type { UserAccount } from "../lib/user-accounts";

/**
 * Regression tests for the 2026-12-08 live defects:
 *
 * 1. /dashboard never loaded in a real browser. The browser POSTs
 *    /api/dashboard with a real device fingerprint and an anon id;
 *    the scripted check that "verified" the build sent neither, so
 *    listDeviceVotes short-circuited and the route returned 200.
 *    With either identity present, the old SQL ran
 *    `... OR (? IS NOT NULL AND ...)` — a parameter in an
 *    IS NOT NULL position, whose type Postgres cannot infer in the
 *    extended protocol (42P18), so every browser request 500'd.
 *    These tests pin the query shape for the browser's payload and
 *    drive the dashboard assembly with that exact payload through
 *    the REAL query builder (behind a fake queryAll that enforces
 *    the same Postgres typing rule).
 *
 * 2. A stale line claimed "One vote = 1 DOSR" (a poll vote earns
 *    5 DOSR; 1 DOSR is the scorecard-share rate). The final test
 *    sweeps the user-facing sources so no contradictory DOSR
 *    amount can ship again.
 */

const HASH = "a".repeat(64);
const ANON = "anon-x7k2p9test";

const ACCOUNT: UserAccount = {
  id: "acct-1",
  phone: "08031234567",
  name: "DOSR Claim Test",
  sessionVersion: 0,
  phoneVerifiedAt: "2026-12-10T00:00:00.000Z",
  createdAt: "2026-12-08T06:42:36.192Z",
};

/** Mirrors Postgres: a `?` placeholder in an IS [NOT] NULL position is untypable. */
function assertPostgresTypable(sql: string) {
  assert.ok(
    !/\?\s+IS\s+(NOT\s+)?NULL/i.test(sql),
    `parameter in an IS NULL position — Postgres cannot infer its type: ${sql}`,
  );
  const placeholders = (sql.match(/\?/g) ?? []).length;
  return placeholders;
}

test("deviceVotesQuery: browser shape (device hash + anon id)", () => {
  const q = deviceVotesQuery(HASH, ANON);
  assert.ok(q);
  assert.equal(assertPostgresTypable(q.sql), q.params.length);
  assert.deepEqual(q.params, [HASH, ANON]);
  assert.match(q.sql, /pv\.device_hash = \?/);
  assert.match(q.sql, /pv\.device_hash IS NULL AND pv\.anon_id = \?/);
});

test("deviceVotesQuery: device hash only", () => {
  const q = deviceVotesQuery(HASH, null);
  assert.ok(q);
  assert.equal(assertPostgresTypable(q.sql), q.params.length);
  assert.deepEqual(q.params, [HASH]);
  assert.ok(!q.sql.includes("anon_id = ?"));
});

test("deviceVotesQuery: anon id only (pre-fingerprint rows)", () => {
  const q = deviceVotesQuery(null, ANON);
  assert.ok(q);
  assert.equal(assertPostgresTypable(q.sql), q.params.length);
  assert.deepEqual(q.params, [ANON]);
  assert.match(q.sql, /pv\.device_hash IS NULL AND pv\.anon_id = \?/);
});

test("deviceVotesQuery: neither identity → no query", () => {
  assert.equal(deviceVotesQuery(null, null), null);
});

test("dashboard assembly with the browser's exact payload, through the real query builder", async () => {
  const voteRow: DeviceVoteRow = {
    poll_id: "poll-1",
    option_index: 0,
    question: "Has fuel availability eased costs in your community?",
    options: [
      { text: "Significantly eased", votes: 1 },
      { text: "No change", votes: 0 },
    ],
    total_votes: 1,
    status: "active",
    closes_at: null,
  };

  let seenSql = "";
  let seenParams: unknown[] = [];
  const deps: DashboardDeps = {
    loadAccount: async () => ACCOUNT,
    balance: async () => "5",
    unclaimed: async () => ({ events: [], count: 0, totalDosr: 0 }),
    claimedByAccount: async () => [],
    partnerHistory: async () => [],
    // The production wiring, with only the DB transport faked:
    // the fake enforces the Postgres parameter-typing rule, so the
    // old query would throw here exactly as it did in production.
    deviceVotes: async (deviceHash, anonId) => {
      const q = deviceVotesQuery(deviceHash, anonId);
      if (!q) return [];
      assertPostgresTypable(q.sql);
      seenSql = q.sql;
      seenParams = q.params;
      return [voteRow];
    },
    phoneLocked: async () => true,
  };

  const data = await buildDashboardData(deps, { deviceHash: HASH, anonId: ANON });
  assert.equal(data.signedOut, false);
  if (data.signedOut) return;
  assert.deepEqual(seenParams, [HASH, ANON]);
  assert.match(seenSql, /FROM poll_votes pv/);
  assert.equal(data.dosr.balance, "5");
  assert.equal(data.account.phoneLocked, true);
  assert.equal(data.votes.length, 1);
  assert.equal(data.votes[0].myOptionText, "Significantly eased");
  assert.equal(data.votes[0].status, "open");
});

test("DOSR copy sweep: no stale or contradictory amounts in user-facing sources", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const files = [
    "app/polls/page.tsx",
    "app/dashboard/page.tsx",
    "components/ShareScoreCard.tsx",
    "components/AccountAuthForm.tsx",
    "lib/dosr/rules.ts",
  ];
  const stale = [
    /one vote\s*=\s*1\s*DOSR/i,
    /vote\s*=\s*1\s*DOSR/i,
    /reward token of evote/i,
    /earn 1 DOSR[^.]*vote/i,
    /vote[^.]*earn 1 DOSR/i,
  ];
  for (const file of files) {
    const source = readFileSync(join(root, file), "utf8");
    for (const pattern of stale) {
      assert.ok(!pattern.test(source), `${file} contains stale DOSR copy: ${pattern}`);
    }
  }
  // The true rules stay pinned at their single source.
  assert.equal(DOSR_EVENT_AMOUNTS.poll_vote, 5);
  assert.equal(DOSR_EVENT_AMOUNTS.scorecard_share, 1);
  const polls = readFileSync(join(root, "app/polls/page.tsx"), "utf8");
  assert.match(polls, /earn 5 DOSR/);
  assert.match(polls, /\+5 DOSR to claim/);
});
