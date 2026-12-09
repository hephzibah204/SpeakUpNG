import { accrueDosrEvent, type AccrueResult } from "./claims";
import type { DosrClaimsStore } from "./claims";
import { validDeviceHash } from "../polls/vote-logic";

/**
 * DOSR accrual hooks — fire-and-log.
 *
 * CLAIM MODEL (2026-12-08): a poll vote or a score-card share no
 * longer credits DOSR directly. Each hook writes ONE pending
 * claim (an accrual) tied to the voter's device hash; the DOSR
 * itself is credited later, when a user with an Evote account
 * claims from that device (see lib/dosr/claim-service.ts).
 *
 * Hooks never throw and never block the underlying action: a
 * vote or a share completes whether or not the accrual writes.
 * Only fingerprinted ("verified device") users accrue; callers
 * must not invoke these hooks without a valid device hash.
 *
 * The production store is imported lazily so unit tests can
 * import this module (with a fake store) without touching the
 * database layer.
 */

async function defaultStore(): Promise<DosrClaimsStore> {
  const mod = await import("./claims-store");
  return mod.dosrClaimsStore;
}

function logFailure(eventType: string, result: AccrueResult): void {
  // already_accrued and cap_exceeded are ordinary outcomes of the
  // rules, not operator failures.
  if (result.code === "already_accrued" || result.code === "cap_exceeded") return;
  console.error(`[dosr] accrual failed for ${eventType}:`, result.code, result.message ?? "");
}

/** First vote in a poll accrues one `poll_vote` claim (5 DOSR). */
export async function accrueForPollVote(
  deviceHash: string,
  pollId: string,
  store?: DosrClaimsStore,
): Promise<AccrueResult> {
  try {
    const result = await accrueDosrEvent(store ?? (await defaultStore()), {
      deviceHash,
      eventType: "poll_vote",
      refId: pollId,
    });
    if (!result.accrued) logFailure("poll_vote", result);
    return result;
  } catch (err) {
    const result: AccrueResult = {
      accrued: false,
      code: "store_error",
      message: err instanceof Error ? err.message : "Accrual failed.",
    };
    logFailure("poll_vote", result);
    return result;
  }
}

/**
 * 2027 mock-election votes earn the same `poll_vote` claim as a
 * citizen poll (5 DOSR) — the elections surface is the flagship
 * voting surface, so it accrues under the same event, amount and
 * cap. Ref ids are deterministic per race, so the claims store's
 * (device, event, ref) uniqueness gives exactly one accrual per
 * device per race no matter how often the vote is cast or changed.
 */
export const ELECTION_2027_PRESIDENTIAL_REF_ID = "2027:presidential";

/**
 * Claims ref id for a 2027 sub-presidential race:
 * `2027:{tier}:{slug}`, where the slug is the race key the client
 * itself keys the vote by — the state for governorship, the
 * district (falling back to the state) for senate/reps/assembly/
 * lga — slugified so the same race always produces the same id.
 */
export function election2027RaceRefId(tier: string, raceKey: string): string {
  const slug = raceKey
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `2027:${tier}:${slug}`;
}

/**
 * Accrue the 5 DOSR `poll_vote` claim for one 2027 mock-election
 * vote. Returns whether this vote accrued; a device accrues once
 * per race, so repeat votes return false. Fire-and-log like every
 * hook here: no fingerprint (or a malformed one) accrues nothing,
 * a store failure accrues nothing, and it never throws — the vote
 * response must not depend on it.
 */
export async function accrueForElectionVote(
  deviceHash: unknown,
  refId: string,
  store?: DosrClaimsStore,
): Promise<boolean> {
  const hash = validDeviceHash(deviceHash);
  if (!hash) return false;
  const result = await accrueForPollVote(hash, refId, store);
  return result.accrued;
}

/** A shared/downloaded score card accrues one `scorecard_share` claim (1 DOSR). */
export async function accrueForScorecardShared(
  deviceHash: string,
  cardId: string,
  store?: DosrClaimsStore,
): Promise<AccrueResult> {
  try {
    const result = await accrueDosrEvent(store ?? (await defaultStore()), {
      deviceHash,
      eventType: "scorecard_share",
      refId: cardId,
    });
    if (!result.accrued) logFailure("scorecard_share", result);
    return result;
  } catch (err) {
    const result: AccrueResult = {
      accrued: false,
      code: "store_error",
      message: err instanceof Error ? err.message : "Accrual failed.",
    };
    logFailure("scorecard_share", result);
    return result;
  }
}
