import type { PendingClaim, UnclaimedSummary } from "./dosr/claims";
import type { DosrHistoryEntry } from "./dosr/client";
import type { UserAccount } from "./user-accounts";
import type { DeviceVoteRow } from "./polls/vote-store";

/**
 * Dashboard data assembly — everything the signed-in /dashboard
 * shows, gathered behind injectable dependencies so the rules
 * are unit-testable without a database or the partner API:
 *
 * - signed out (no version-checked account) → { signedOut: true }
 *   and nothing else is loaded;
 * - the DOSR balance is passed through exactly as the partner
 *   API returns it — a string when real, null when there is
 *   nothing real to show (never a placeholder figure);
 * - the unclaimed total comes straight from the device's
 *   accrual rows, so it always matches what a claim would pay;
 * - DOSR activity prefers the partner API's consolidated
 *   history (allowed because Evote credited this user); when
 *   that read is unavailable it degrades to the local claim
 *   history — prizes this account claimed on Evote — and says
 *   which source it used.
 */

export interface DashboardDeps {
  /** The version-checked signed-in account, or null. */
  loadAccount(): Promise<UserAccount | null>;
  /** Consolidated DOSR balance for the account's phone, or null when nothing real to show. */
  balance(phone: string): Promise<string | null>;
  /** Unclaimed accruals on this device. */
  unclaimed(deviceHash: string | null): Promise<UnclaimedSummary>;
  /** Prizes this account has claimed (local DOSR activity). */
  claimedByAccount(accountId: string): Promise<PendingClaim[]>;
  /** Partner-API consolidated history, or null when unreadable. */
  partnerHistory(phone: string): Promise<DosrHistoryEntry[] | null>;
  /** Polls this device voted in, joined with poll data. */
  deviceVotes(deviceHash: string | null, anonId: string | null): Promise<DeviceVoteRow[]>;
  /** Whether the account's phone is locked to its DOSR (has claimed). */
  phoneLocked(accountId: string): Promise<boolean>;
}

export interface DashboardActivityEntry {
  /** Human label, e.g. "Poll vote prize". */
  label: string;
  /** Signed DOSR amount as a decimal string ("5", "-5"). */
  amountDosr: string;
  /** Crediting platform slug when it isn't Evote, else null. */
  platform: string | null;
  /** ISO timestamp, or null when the source carries none. */
  at: string | null;
}

export interface DashboardVoteOption {
  text: string;
  votes: number;
  pct: number;
  mine: boolean;
}

export interface DashboardVote {
  pollId: string;
  question: string;
  status: "open" | "closed";
  closesAt: string | null;
  totalVotes: number;
  myOptionIndex: number;
  myOptionText: string | null;
  options: DashboardVoteOption[];
}

export type DashboardData =
  | { signedOut: true }
  | {
      signedOut: false;
      account: {
        id: string;
        phone: string;
        name: string | null;
        memberSince: string;
        phoneLocked: boolean;
        phoneVerified: boolean;
      };
      dosr: {
        balance: string | null;
        unclaimedTotal: number;
        unclaimedCount: number;
        unclaimedEvents: { eventType: string; refId: string; amountDosr: number }[];
        activity: DashboardActivityEntry[];
        activitySource: "partner" | "claims";
      };
      votes: DashboardVote[];
    };

const EVENT_LABELS: Record<string, string> = {
  poll_vote: "Poll vote prize",
  scorecard_share: "Scorecard share prize",
};

export function eventLabel(eventType: string | null): string {
  if (eventType && EVENT_LABELS[eventType]) return EVENT_LABELS[eventType];
  return "DOSR activity";
}

/** Epoch ms (or seconds, defensively) → ISO string; null when unusable. */
export function epochToIso(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0) return null;
  const ms = value < 1e12 ? value * 1000 : value;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function parseOptions(raw: unknown): { text: string; votes: number }[] {
  let parsed: unknown = raw;
  if (typeof raw === "string") {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  return parsed.map((o) => {
    const rec = (o ?? {}) as Record<string, unknown>;
    return {
      text: typeof rec.text === "string" ? rec.text : "",
      votes: Number(rec.votes ?? 0) || 0,
    };
  });
}

export function shapeVote(row: DeviceVoteRow, now: number = Date.now()): DashboardVote {
  const options = parseOptions(row.options);
  const totalVotes = Number(row.total_votes ?? 0) || 0;
  const closesAt = row.closes_at ? new Date(row.closes_at).toISOString() : null;
  const open =
    row.status === "active" && (!closesAt || new Date(closesAt).getTime() > now);
  return {
    pollId: row.poll_id,
    question: row.question,
    status: open ? "open" : "closed",
    closesAt,
    totalVotes,
    myOptionIndex: row.option_index,
    myOptionText: options[row.option_index]?.text ?? null,
    options: options.map((o, i) => ({
      text: o.text,
      votes: o.votes,
      pct: totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0,
      mine: i === row.option_index,
    })),
  };
}

export async function buildDashboardData(
  deps: DashboardDeps,
  input: { deviceHash: string | null; anonId: string | null },
): Promise<DashboardData> {
  const account = await deps.loadAccount();
  if (!account) return { signedOut: true };

  // Until the account proves it owns its phone number, that number's
  // DOSR balance and history stay hidden — registering with someone
  // else's number must reveal nothing about their DOSR.
  const phoneVerified = Boolean(account.phoneVerifiedAt);
  const [balance, unclaimed, claimed, partner, votes, locked] = await Promise.all([
    phoneVerified ? deps.balance(account.phone) : Promise.resolve(null),
    deps.unclaimed(input.deviceHash),
    deps.claimedByAccount(account.id),
    phoneVerified ? deps.partnerHistory(account.phone) : Promise.resolve(null),
    deps.deviceVotes(input.deviceHash, input.anonId),
    deps.phoneLocked(account.id),
  ]);

  let activity: DashboardActivityEntry[];
  let activitySource: "partner" | "claims";
  if (partner) {
    activitySource = "partner";
    activity = partner.map((e) => ({
      label: eventLabel(e.eventType),
      amountDosr: e.deltaDosr,
      platform: e.platform && e.platform !== "evote" ? e.platform : null,
      at: epochToIso(e.createdAt),
    }));
  } else {
    activitySource = "claims";
    activity = claimed.map((c) => ({
      label: eventLabel(c.eventType),
      amountDosr: String(c.amountDosr),
      platform: null,
      at: c.claimedAt,
    }));
  }

  return {
    signedOut: false,
    account: {
      id: account.id,
      phone: account.phone,
      name: account.name,
      memberSince: account.createdAt,
      phoneLocked: locked,
      phoneVerified,
    },
    dosr: {
      balance,
      unclaimedTotal: unclaimed.totalDosr,
      unclaimedCount: unclaimed.count,
      unclaimedEvents: unclaimed.events.map((e) => ({
        eventType: e.eventType,
        refId: e.refId,
        amountDosr: e.amountDosr,
      })),
      activity,
      activitySource,
    },
    votes: votes.map((v) => shapeVote(v)),
  };
}
