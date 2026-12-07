import { earnDosr, type DosrEarnOutcome } from "./client";

/**
 * DOSR earn hooks — fire-and-log.
 *
 * Each hook fires exactly one earn event for one completed Evote
 * action and logs a failure to the server console (Evote's operator
 * log) when the partner API declines or is unreachable. Hooks never
 * throw and never block the underlying action: a poll vote or a
 * score-card share completes whether or not DOSR credits.
 *
 * Identity is the device fingerprint (64-char SHA-256 hex). Only
 * fingerprinted ("verified device") users earn; callers must not
 * invoke these hooks without one.
 */

type EarnFn = (input: {
  identity: string;
  eventType: string;
  idempotencyKey: string;
  reference?: string;
}) => Promise<DosrEarnOutcome>;

function logFailure(eventType: string, outcome: DosrEarnOutcome): void {
  // not_configured is the inert state (no key provisioned yet) —
  // expected, not an operator failure.
  if (outcome.code === "not_configured") return;
  console.error(`[dosr] earn failed for ${eventType}:`, outcome.code, outcome.message ?? "");
}

/** First vote in a poll: event `poll_vote`, idempotency `${pollId}:${deviceHash}`. */
export async function earnForPollVote(
  deviceHash: string,
  pollId: string,
  earn: EarnFn = earnDosr,
): Promise<DosrEarnOutcome> {
  try {
    const outcome = await earn({
      identity: deviceHash,
      eventType: "poll_vote",
      idempotencyKey: `${pollId}:${deviceHash}`,
      reference: pollId,
    });
    if (!outcome.ok) logFailure("poll_vote", outcome);
    return outcome;
  } catch (err) {
    const outcome: DosrEarnOutcome = {
      ok: false,
      code: "network_error",
      message: err instanceof Error ? err.message : "DOSR earn request failed.",
    };
    logFailure("poll_vote", outcome);
    return outcome;
  }
}

/** Score card shared/downloaded: event `scorecard_shared`, idempotency `${deviceHash}:${cardId}`. */
export async function earnForScorecardShared(
  deviceHash: string,
  cardId: string,
  earn: EarnFn = earnDosr,
): Promise<DosrEarnOutcome> {
  try {
    const outcome = await earn({
      identity: deviceHash,
      eventType: "scorecard_shared",
      idempotencyKey: `${deviceHash}:${cardId}`,
      reference: cardId,
    });
    if (!outcome.ok) logFailure("scorecard_shared", outcome);
    return outcome;
  } catch (err) {
    const outcome: DosrEarnOutcome = {
      ok: false,
      code: "network_error",
      message: err instanceof Error ? err.message : "DOSR earn request failed.",
    };
    logFailure("scorecard_shared", outcome);
    return outcome;
  }
}
