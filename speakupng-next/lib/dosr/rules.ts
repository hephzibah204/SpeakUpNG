/**
 * DOSR earning rules on Evote — the single source for amounts and
 * caps. These mirror the live partner-API event rules for Evote
 * (poll_vote 5 DOSR, scorecard_share 1 DOSR); the partner API
 * remains the authority at claim time and can decline an earn
 * (e.g. its own epoch cap), which the claim flow handles by
 * leaving the accrual unclaimed.
 *
 * Caps are enforced at ACCRUAL time on Evote and count claimed
 * and unclaimed accruals together, so claiming can never reopen
 * earning room inside the same cap.
 */

export const DOSR_EVENT_TYPES = ["poll_vote", "scorecard_share"] as const;

export type DosrEventType = (typeof DOSR_EVENT_TYPES)[number];

export const DOSR_EVENT_AMOUNTS: Record<DosrEventType, number> = {
  poll_vote: 5,
  scorecard_share: 1,
};

/** Max accruals per device per event type (claimed + unclaimed). */
export const DOSR_EVENT_CAPS: Record<DosrEventType, number> = {
  poll_vote: 30,
  scorecard_share: 20,
};

export function isDosrEventType(value: unknown): value is DosrEventType {
  return typeof value === "string" && (DOSR_EVENT_TYPES as readonly string[]).includes(value);
}
