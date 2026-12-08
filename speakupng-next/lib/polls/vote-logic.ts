/**
 * Poll vote logic — injectable so it can be unit-tested without a
 * database or the DOSR partner API.
 *
 * Rules:
 * - A user CAN change their vote. A first vote inserts a row and
 *   increments the chosen option (total_votes is bumped by the DB
 *   trigger on INSERT). A change updates the row, decrements the old
 *   option and increments the new one; total_votes is unchanged.
 * - Identity is (poll_id, device fingerprint) when a fingerprint is
 *   present, otherwise (poll_id, anon_id). Anonymous voting keeps
 *   working without a fingerprint.
 * - CLAIM MODEL (2026-12-08): a first vote by a fingerprinted
 *   ("verified device") user no longer credits DOSR directly.
 *   It ACCRUES a pending claim (event `poll_vote`, 5 DOSR) tied
 *   to the device; the DOSR is credited only when a user with an
 *   Evote account claims from that device. Vote changes and
 *   repeat votes accrue nothing.
 * - The accrual is fire-and-log: any accrual failure (already
 *   accrued, cap reached, store down) leaves the recorded vote
 *   untouched.
 */

export interface PollVoteRow {
  id: string;
  option_index: number;
}

export interface PollVoteStore {
  /** Find the existing vote for this identity in this poll, if any. */
  findVote(
    pollId: string,
    identity: { anonId: string; deviceHash: string | null },
  ): Promise<PollVoteRow | undefined>;
  insertVote(input: {
    pollId: string;
    anonId: string;
    deviceHash: string | null;
    optionIndex: number;
  }): Promise<void>;
  updateVote(id: string, optionIndex: number, deviceHash: string | null): Promise<void>;
  /** Adjust one option's JSONB vote count by delta (+1 / -1). */
  adjustOptionCount(pollId: string, optionIndex: number, delta: number): Promise<void>;
}

export interface AccrueOutcomeLike {
  accrued: boolean;
  code?: string;
  message?: string;
}

export type PollVoteAccrueFn = (input: {
  deviceHash: string;
  pollId: string;
}) => Promise<AccrueOutcomeLike>;

export interface CastVoteInput {
  pollId: string;
  anonId: string;
  optionIndex: number;
  /** Raw value from the client; validated before use. */
  deviceHash?: string | null;
}

export interface CastVoteResult {
  status: "created" | "changed" | "unchanged";
  /** True only when a first vote by a fingerprinted user accrued a DOSR claim. */
  dosrAccrued: boolean;
  accrueOutcome?: AccrueOutcomeLike;
  /** The validated device fingerprint, or null for anonymous voters. */
  deviceHash: string | null;
}

const DEVICE_HASH_RE = /^[0-9a-f]{64}$/i;

/** A device fingerprint only counts (for identity and earning) in its full 64-hex form. */
export function validDeviceHash(value: unknown): string | null {
  return typeof value === "string" && DEVICE_HASH_RE.test(value) ? value.toLowerCase() : null;
}

function isUniqueViolation(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? "");
  return /unique|duplicate|constraint/i.test(message);
}

export async function castPollVote(
  deps: { store: PollVoteStore; accrue?: PollVoteAccrueFn },
  input: CastVoteInput,
): Promise<CastVoteResult> {
  if (!input.pollId || !input.anonId) throw new Error("Invalid data");
  if (!Number.isInteger(input.optionIndex) || input.optionIndex < 0) {
    throw new Error("Invalid data");
  }

  const deviceHash = validDeviceHash(input.deviceHash);
  const identity = { anonId: input.anonId, deviceHash };
  const { store } = deps;

  let existing = await store.findVote(input.pollId, identity);

  if (!existing) {
    try {
      await store.insertVote({
        pollId: input.pollId,
        anonId: input.anonId,
        deviceHash,
        optionIndex: input.optionIndex,
      });
    } catch (err) {
      // Lost a race against a concurrent first vote for the same
      // identity — fall through and treat it as a vote change.
      if (!isUniqueViolation(err)) throw err;
      existing = await store.findVote(input.pollId, identity);
      if (!existing) throw err;
    }
    if (!existing) {
      await store.adjustOptionCount(input.pollId, input.optionIndex, 1);

      // Accrue on FIRST vote only, fingerprinted users only,
      // fire-and-log: an accrual failure never affects the vote.
      let dosrAccrued = false;
      let accrueOutcome: AccrueOutcomeLike | undefined;
      if (deviceHash && deps.accrue) {
        try {
          accrueOutcome = await deps.accrue({ deviceHash, pollId: input.pollId });
          dosrAccrued = accrueOutcome.accrued;
        } catch (err) {
          accrueOutcome = {
            accrued: false,
            code: "store_error",
            message: err instanceof Error ? err.message : "DOSR accrual failed.",
          };
        }
      }
      return { status: "created", dosrAccrued, accrueOutcome, deviceHash };
    }
  }

  // Capture before updating: a store may return a live row object
  // that updateVote then mutates.
  const previousOption = existing.option_index;
  if (previousOption === input.optionIndex) {
    return { status: "unchanged", dosrAccrued: false, deviceHash };
  }

  await store.updateVote(existing.id, input.optionIndex, deviceHash);
  await store.adjustOptionCount(input.pollId, previousOption, -1);
  await store.adjustOptionCount(input.pollId, input.optionIndex, 1);
  // Vote changes accrue nothing.
  return { status: "changed", dosrAccrued: false, deviceHash };
}
