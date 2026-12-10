import { test } from "node:test";
import assert from "node:assert/strict";

import {
  accrueDosrEvent,
  claimDosrAccruals,
  getUnclaimedSummary,
  type ClaimEarnFn,
} from "../lib/dosr/claims";
import {
  accountPhoneLocked,
  changeAccountName,
  changeAccountPassword,
  changeAccountPhone,
} from "../lib/account-service";
import {
  buildDashboardData,
  shapeVote,
  type DashboardDeps,
} from "../lib/dashboard-data";
import {
  createUserSessionToken,
  hashPassword,
  sessionMatchesAccountVersion,
  verifyPassword,
  verifyUserSessionToken,
} from "../lib/user-auth";
import { DOSR_LAUNCH_LINE } from "../lib/dosr/rules";
import type { UserAccount } from "../lib/user-accounts";
import { FakeAccountStore, FakeClaimsStore } from "./fakes";

const HASH = "d".repeat(64);
const ACCOUNT: UserAccount = {
  id: "acct-1",
  phone: "08031234567",
  name: "DOSR Claim Test",
  sessionVersion: 0,
  phoneVerifiedAt: "2026-12-10T00:00:00.000Z",
  createdAt: "2026-12-08T00:00:00.000Z",
};

function dashboardDeps(overrides: Partial<DashboardDeps> = {}): DashboardDeps {
  return {
    loadAccount: async () => ACCOUNT,
    balance: async () => null,
    unclaimed: async () => ({ events: [], count: 0, totalDosr: 0 }),
    claimedByAccount: async () => [],
    partnerHistory: async () => null,
    deviceVotes: async () => [],
    phoneLocked: async () => false,
    ...overrides,
  };
}

test("dashboard assembly: signed-out guard loads nothing else", async () => {
  let otherLoads = 0;
  const deps = dashboardDeps({
    loadAccount: async () => null,
    balance: async () => {
      otherLoads += 1;
      return "5";
    },
    deviceVotes: async () => {
      otherLoads += 1;
      return [];
    },
  });
  const data = await buildDashboardData(deps, { deviceHash: HASH, anonId: "anon-1" });
  assert.deepEqual(data, { signedOut: true });
  assert.equal(otherLoads, 0);
});

test("dashboard assembly: balance passes through only when real", async () => {
  const withBalance = await buildDashboardData(
    dashboardDeps({ balance: async () => "15" }),
    { deviceHash: HASH, anonId: null },
  );
  assert.equal(withBalance.signedOut, false);
  if (!withBalance.signedOut) assert.equal(withBalance.dosr.balance, "15");

  const without = await buildDashboardData(dashboardDeps(), {
    deviceHash: HASH,
    anonId: null,
  });
  assert.equal(without.signedOut, false);
  if (!without.signedOut) assert.equal(without.dosr.balance, null);
});

test("dashboard assembly: unclaimed total matches the accrual rows", async () => {
  const store = new FakeClaimsStore();
  await accrueDosrEvent(store, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-1" });
  await accrueDosrEvent(store, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-2" });
  await accrueDosrEvent(store, { deviceHash: HASH, eventType: "scorecard_share", refId: "card-1" });

  const data = await buildDashboardData(
    dashboardDeps({
      unclaimed: (hash) =>
        hash ? getUnclaimedSummary(store, hash) : Promise.resolve({ events: [], count: 0, totalDosr: 0 }),
    }),
    { deviceHash: HASH, anonId: null },
  );
  assert.equal(data.signedOut, false);
  if (!data.signedOut) {
    assert.equal(data.dosr.unclaimedTotal, 11);
    assert.equal(data.dosr.unclaimedCount, 3);
    assert.equal(data.dosr.unclaimedEvents.length, 3);
  }
});

test("dashboard assembly: activity prefers partner history, degrades to claimed prizes", async () => {
  const claimed = [
    {
      id: "c1",
      deviceHash: HASH,
      eventType: "poll_vote" as const,
      refId: "poll-1",
      amountDosr: 5,
      status: "claimed" as const,
      claimedBy: ACCOUNT.id,
      claimedAt: "2026-12-08T01:00:00.000Z",
    },
  ];

  const degraded = await buildDashboardData(
    dashboardDeps({ claimedByAccount: async () => claimed, partnerHistory: async () => null }),
    { deviceHash: HASH, anonId: null },
  );
  assert.equal(degraded.signedOut, false);
  if (!degraded.signedOut) {
    assert.equal(degraded.dosr.activitySource, "claims");
    assert.equal(degraded.dosr.activity.length, 1);
    assert.equal(degraded.dosr.activity[0].label, "Poll vote prize");
    assert.equal(degraded.dosr.activity[0].amountDosr, "5");
  }

  const fromPartner = await buildDashboardData(
    dashboardDeps({
      claimedByAccount: async () => claimed,
      partnerHistory: async () => [
        {
          journalId: "j1",
          type: "earn",
          deltaDosr: "5",
          platform: "evote",
          eventType: "poll_vote",
          createdAt: 1796700000000,
        },
        {
          journalId: "j2",
          type: "earn",
          deltaDosr: "1",
          platform: "weyra",
          eventType: null,
          createdAt: 1796700100000,
        },
      ],
    }),
    { deviceHash: HASH, anonId: null },
  );
  assert.equal(fromPartner.signedOut, false);
  if (!fromPartner.signedOut) {
    assert.equal(fromPartner.dosr.activitySource, "partner");
    assert.equal(fromPartner.dosr.activity.length, 2);
    assert.equal(fromPartner.dosr.activity[0].platform, null); // evote itself is not tagged
    assert.equal(fromPartner.dosr.activity[1].platform, "weyra");
    assert.ok(fromPartner.dosr.activity[0].at);
  }
});

test("claiming from the dashboard path credits exactly once across repeat claims", async () => {
  const store = new FakeClaimsStore();
  await accrueDosrEvent(store, { deviceHash: HASH, eventType: "poll_vote", refId: "poll-1" });
  await accrueDosrEvent(store, { deviceHash: HASH, eventType: "scorecard_share", refId: "card-1" });

  // The dashboard's Claim button calls the same claim service
  // (claimDosrAccruals) the /api/dosr/claim route uses.
  const creditedKeys = new Set<string>();
  let earnCalls = 0;
  const earn: ClaimEarnFn = async (input) => {
    earnCalls += 1;
    creditedKeys.add(input.idempotencyKey);
    return { ok: true };
  };
  const input = { deviceHash: HASH, accountId: ACCOUNT.id, phone: ACCOUNT.phone };

  const first = await claimDosrAccruals(store, earn, input);
  assert.equal(first.claimedCount, 2);
  assert.equal(first.claimedDosr, 6);

  const second = await claimDosrAccruals(store, earn, input);
  assert.equal(second.claimedCount, 0);
  assert.equal(second.claimedDosr, 0);
  assert.equal(earnCalls, 2, "the partner earn fires once per event, never twice");
  assert.equal(creditedKeys.size, 2);
});

test("phone rule: changeable before the first claim, refused after", async () => {
  const store = new FakeAccountStore().add({
    ...ACCOUNT,
    passwordHash: await hashPassword("pw123456"),
  });

  assert.equal(await accountPhoneLocked(store, ACCOUNT.id), false);
  const before = await changeAccountPhone(store, {
    accountId: ACCOUNT.id,
    newPhone: "08039998888",
  });
  assert.equal(before.ok, true);
  if (before.ok) assert.equal(before.value.phone, "08039998888");

  store.setClaimedCount(ACCOUNT.id, 1);
  assert.equal(await accountPhoneLocked(store, ACCOUNT.id), true);
  const after = await changeAccountPhone(store, {
    accountId: ACCOUNT.id,
    newPhone: "08037776666",
  });
  assert.equal(after.ok, false);
  if (!after.ok) {
    assert.equal(after.status, 403);
    assert.match(after.error, /linked to your DOSR/);
  }
  // The number on the account is untouched by the refused change.
  assert.equal((await store.findById(ACCOUNT.id))?.phone, "08039998888");
});

test("phone rule: keeping the same number is fine even when locked; another account's number conflicts", async () => {
  const store = new FakeAccountStore()
    .add({ ...ACCOUNT, passwordHash: "x" })
    .add({
      id: "acct-2",
      phone: "08031112222",
      name: null,
      sessionVersion: 0,
  phoneVerifiedAt: "2026-12-10T00:00:00.000Z",
      createdAt: "2026-12-08T00:00:00.000Z",
      passwordHash: "y",
    });
  store.setClaimedCount(ACCOUNT.id, 3);

  const same = await changeAccountPhone(store, { accountId: ACCOUNT.id, newPhone: ACCOUNT.phone });
  assert.equal(same.ok, true);

  store.setClaimedCount(ACCOUNT.id, 0);
  const conflict = await changeAccountPhone(store, {
    accountId: ACCOUNT.id,
    newPhone: "08031112222",
  });
  assert.equal(conflict.ok, false);
  if (!conflict.ok) assert.equal(conflict.status, 409);
});

test("name change trims, clears, and rejects over-long names", async () => {
  const store = new FakeAccountStore().add({ ...ACCOUNT, passwordHash: "x" });
  const saved = await changeAccountName(store, { accountId: ACCOUNT.id, name: "  Ada Lovelace " });
  assert.equal(saved.ok, true);
  if (saved.ok) assert.equal(saved.value.name, "Ada Lovelace");
  const cleared = await changeAccountName(store, { accountId: ACCOUNT.id, name: "  " });
  assert.equal(cleared.ok, true);
  if (cleared.ok) assert.equal(cleared.value.name, null);
  const tooLong = await changeAccountName(store, {
    accountId: ACCOUNT.id,
    name: "x".repeat(81),
  });
  assert.equal(tooLong.ok, false);
});

test("password change: wrong current refused; correct works, old password dies, other sessions invalidated", async () => {
  const store = new FakeAccountStore().add({
    ...ACCOUNT,
    passwordHash: await hashPassword("old-password"),
  });

  const wrong = await changeAccountPassword(store, {
    accountId: ACCOUNT.id,
    currentPassword: "not-the-password",
    newPassword: "new-password",
  });
  assert.equal(wrong.ok, false);
  if (!wrong.ok) assert.equal(wrong.status, 403);

  // A session issued before the change, at version 0.
  const oldToken = createUserSessionToken(ACCOUNT);
  const oldSession = verifyUserSessionToken(oldToken);
  assert.ok(oldSession);
  assert.equal(sessionMatchesAccountVersion(oldSession, ACCOUNT), true);

  const done = await changeAccountPassword(store, {
    accountId: ACCOUNT.id,
    currentPassword: "old-password",
    newPassword: "new-password",
  });
  assert.equal(done.ok, true);
  if (!done.ok) return;
  assert.equal(done.value.sessionVersion, 1);

  const after = await store.findById(ACCOUNT.id);
  assert.ok(after);
  assert.equal(await verifyPassword("new-password", after.passwordHash), true);
  assert.equal(await verifyPassword("old-password", after.passwordHash), false);

  // The pre-change session no longer matches the account…
  assert.equal(sessionMatchesAccountVersion(oldSession, after), false);
  // …but a fresh session issued at the new version does.
  const newSession = verifyUserSessionToken(createUserSessionToken(after));
  assert.ok(newSession);
  assert.equal(sessionMatchesAccountVersion(newSession, after), true);
});

test("password change: too-short new password refused before any write", async () => {
  const store = new FakeAccountStore().add({
    ...ACCOUNT,
    passwordHash: await hashPassword("old-password"),
  });
  const res = await changeAccountPassword(store, {
    accountId: ACCOUNT.id,
    currentPassword: "old-password",
    newPassword: "short",
  });
  assert.equal(res.ok, false);
  if (!res.ok) assert.equal(res.status, 400);
  assert.equal((await store.findById(ACCOUNT.id))?.sessionVersion, 0);
});

test("launch line copy discipline: tradeable at launch, no price/value/investment promises", () => {
  assert.match(DOSR_LAUNCH_LINE, /February 2027/);
  assert.match(DOSR_LAUNCH_LINE, /tradeable/);
  for (const banned of ["₦", "price", "invest", "profit", "yield", "guarantee", "worth"]) {
    assert.ok(
      !DOSR_LAUNCH_LINE.toLowerCase().includes(banned),
      `launch line must not contain "${banned}"`,
    );
  }
});

test("shapeVote: percentages, my choice, open/closed from status and close date", () => {
  const base = {
    poll_id: "p1",
    option_index: 1,
    question: "Best policy?",
    options: JSON.stringify([
      { text: "A", votes: 3 },
      { text: "B", votes: 1 },
    ]),
    total_votes: 4,
    status: "active",
    closes_at: null,
  };
  const open = shapeVote(base, Date.parse("2026-12-08T00:00:00Z"));
  assert.equal(open.status, "open");
  assert.equal(open.myOptionText, "B");
  assert.deepEqual(
    open.options.map((o) => [o.pct, o.mine]),
    [
      [75, false],
      [25, true],
    ],
  );

  const closedByDate = shapeVote(
    { ...base, closes_at: "2026-12-01T00:00:00.000Z" },
    Date.parse("2026-12-08T00:00:00Z"),
  );
  assert.equal(closedByDate.status, "closed");

  const closedByStatus = shapeVote({ ...base, status: "closed" });
  assert.equal(closedByStatus.status, "closed");
});

test("dashboard: unverified phone hides balance and partner history", async () => {
  let balanceReads = 0;
  const deps = dashboardDeps({
    loadAccount: async () => ({ ...ACCOUNT, phoneVerifiedAt: null }),
    balance: async () => { balanceReads += 1; return "999"; },
    partnerHistory: async () => [{ journalId: "1", type: "earn", deltaDosr: "5", platform: "evote", eventType: "poll_vote", createdAt: 1 }],
  });
  const data = await buildDashboardData(deps, { deviceHash: HASH, anonId: null });
  assert.equal(data.signedOut, false);
  if (!data.signedOut) {
    assert.equal(data.account.phoneVerified, false);
    assert.equal(data.dosr.balance, null);
    assert.equal(data.dosr.activitySource, "claims");
  }
  assert.equal(balanceReads, 0);
});
