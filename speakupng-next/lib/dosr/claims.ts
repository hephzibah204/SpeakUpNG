import {
  DOSR_EVENT_AMOUNTS,
  DOSR_EVENT_CAPS,
  type DosrEventType,
} from "./rules";

/**
 * DOSR pending-claims logic — the CLAIM model (owner's ruling,
 * 2026-12-08: "Evote users must create an account to claim their
 * prizes").
 *
 * Voting and score-card sharing stay anonymous and frictionless.
 * DOSR no longer credits anyone at action time: each earning
 * event ACCRUES here as an unclaimed balance tied to the voter's
 * device hash. Only a user who creates an Evote account (with a
 * phone number — the DOSR identity) can claim: claiming credits
 * each accrued event to that account's consolidated DOSR balance
 * through the partner API, exactly once per event.
 *
 * This module is storage- and transport-agnostic so it can be
 * unit-tested without a database or the partner API.
 */

export interface PendingClaim {
  id: string;
  deviceHash: string;
  eventType: DosrEventType;
  refId: string;
  amountDosr: number;
  status: "unclaimed" | "claimed";
  claimedBy: string | null;
  claimedAt: string | null;
}

export interface DosrClaimsStore {
  /**
   * Insert one accrual. Returns "inserted", or "duplicate" when
   * an accrual for (device, event, ref) already exists — the
   * per-event-once rule lives in this uniqueness.
   */
  insertClaim(input: {
    deviceHash: string;
    eventType: DosrEventType;
    refId: string;
    amountDosr: number;
  }): Promise<"inserted" | "duplicate">;
  /** All accruals for a device + event type, claimed and unclaimed (the cap count). */
  countByDeviceAndType(deviceHash: string, eventType: DosrEventType): Promise<number>;
  listUnclaimed(deviceHash: string): Promise<PendingClaim[]>;
  markClaimed(id: string, accountId: string): Promise<void>;
}

export interface AccrueResult {
  accrued: boolean;
  /** already_accrued | cap_exceeded | store_error */
  code?: string;
  message?: string;
}

/**
 * Accrue one earning event for a device. Enforces, in order:
 * per-event-once (via the store's uniqueness) and the per-device
 * cap counting claimed + unclaimed accruals together.
 */
export async function accrueDosrEvent(
  store: DosrClaimsStore,
  input: { deviceHash: string; eventType: DosrEventType; refId: string },
): Promise<AccrueResult> {
  const amountDosr = DOSR_EVENT_AMOUNTS[input.eventType];
  try {
    const count = await store.countByDeviceAndType(input.deviceHash, input.eventType);
    if (count >= DOSR_EVENT_CAPS[input.eventType]) {
      return {
        accrued: false,
        code: "cap_exceeded",
        message: `Accrual cap reached for ${input.eventType}.`,
      };
    }
    const result = await store.insertClaim({
      deviceHash: input.deviceHash,
      eventType: input.eventType,
      refId: input.refId,
      amountDosr,
    });
    if (result === "duplicate") {
      return { accrued: false, code: "already_accrued" };
    }
    return { accrued: true };
  } catch (err) {
    return {
      accrued: false,
      code: "store_error",
      message: err instanceof Error ? err.message : "Accrual store failed.",
    };
  }
}

export interface UnclaimedSummary {
  events: PendingClaim[];
  count: number;
  totalDosr: number;
}

export async function getUnclaimedSummary(
  store: DosrClaimsStore,
  deviceHash: string,
): Promise<UnclaimedSummary> {
  const events = await store.listUnclaimed(deviceHash);
  return {
    events,
    count: events.length,
    totalDosr: events.reduce((sum, e) => sum + e.amountDosr, 0),
  };
}

/**
 * The partner-API idempotency key for claiming one accrual.
 * Built only from the event (type + ref + device), so a retry or
 * a double-click replays the SAME key and the partner API can
 * never credit the event twice — whoever claims it.
 */
export function dosrClaimIdempotencyKey(claim: {
  eventType: DosrEventType;
  refId: string;
  deviceHash: string;
}): string {
  return `claim:${claim.eventType}:${claim.refId}:${claim.deviceHash}`;
}

export type ClaimEarnFn = (input: {
  phone: string;
  platformUserId: string;
  eventType: DosrEventType;
  idempotencyKey: string;
  reference?: string;
}) => Promise<{ ok: boolean; code?: string; message?: string }>;

export interface ClaimResult {
  claimedCount: number;
  claimedDosr: number;
  remainingCount: number;
  remainingDosr: number;
  failures: { refId: string; eventType: DosrEventType; code?: string }[];
}

/**
 * Claim every unclaimed accrual on a device for one account.
 * Each event is credited through the partner API and marked
 * claimed ONLY after its earn succeeds; a failure leaves that
 * event unclaimed and claimable later (by this account — claims
 * are device-bound, so any account signed in on this device
 * sees the same unclaimed list, and the first to claim takes
 * them). One event's failure never stops the rest.
 */
export async function claimDosrAccruals(
  store: DosrClaimsStore,
  earn: ClaimEarnFn,
  input: { deviceHash: string; accountId: string; phone: string },
): Promise<ClaimResult> {
  const pending = await store.listUnclaimed(input.deviceHash);
  let claimedCount = 0;
  let claimedDosr = 0;
  const failures: ClaimResult["failures"] = [];

  for (const claim of pending) {
    let outcome: { ok: boolean; code?: string; message?: string };
    try {
      outcome = await earn({
        phone: input.phone,
        platformUserId: input.accountId,
        eventType: claim.eventType,
        idempotencyKey: dosrClaimIdempotencyKey(claim),
        reference: claim.refId,
      });
    } catch (err) {
      outcome = {
        ok: false,
        code: "network_error",
        message: err instanceof Error ? err.message : "DOSR earn request failed.",
      };
    }
    if (outcome.ok) {
      await store.markClaimed(claim.id, input.accountId);
      claimedCount += 1;
      claimedDosr += claim.amountDosr;
    } else {
      failures.push({ refId: claim.refId, eventType: claim.eventType, code: outcome.code });
    }
  }

  const remaining = await getUnclaimedSummary(store, input.deviceHash);
  return {
    claimedCount,
    claimedDosr,
    remainingCount: remaining.count,
    remainingDosr: remaining.totalDosr,
    failures,
  };
}
