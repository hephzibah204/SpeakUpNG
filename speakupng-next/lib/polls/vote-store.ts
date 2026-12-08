import { execute, queryAll, queryFirst } from "@/lib/db";
import type { PollVoteRow, PollVoteStore } from "./vote-logic";

/** One row of "polls this device voted in", joined with the poll itself. */
export interface DeviceVoteRow {
  poll_id: string;
  option_index: number;
  question: string;
  options: unknown; // JSONB: [{ text, votes }] (may arrive as a string)
  total_votes: number | string;
  status: string;
  closes_at: string | null;
}

/**
 * Every poll this device has voted in (device fingerprint match,
 * falling back to rows recorded under the browser's anon id
 * before it had a fingerprint), newest polls first. Votes in
 * Evote are device-based, so this is honestly "this device's
 * votes" — the dashboard labels it exactly that way.
 */
export async function listDeviceVotes(
  deviceHash: string | null,
  anonId: string | null,
): Promise<DeviceVoteRow[]> {
  if (!deviceHash && !anonId) return [];
  return queryAll<DeviceVoteRow>(
    `SELECT pv.poll_id, pv.option_index, p.question, p.options, p.total_votes, p.status, p.closes_at
     FROM poll_votes pv
     JOIN polls p ON p.id = pv.poll_id
     WHERE pv.device_hash = ? OR (? IS NOT NULL AND pv.device_hash IS NULL AND pv.anon_id = ?)
     ORDER BY p.created_at DESC`,
    [deviceHash, anonId, anonId],
  );
}

/**
 * Production PollVoteStore backed by lib/db (Neon Postgres).
 * Identity lookup prefers the device fingerprint (so a vote cast
 * before the device_hash column existed, or from a cleared
 * localStorage, is still found), then falls back to anon_id.
 */
export const pollVoteStore: PollVoteStore = {
  async findVote(pollId, identity) {
    if (identity.deviceHash) {
      const byDevice = await queryFirst<PollVoteRow>(
        `SELECT id, option_index FROM poll_votes WHERE poll_id = ? AND device_hash = ?`,
        [pollId, identity.deviceHash],
      );
      if (byDevice) return byDevice;
    }
    return queryFirst<PollVoteRow>(
      `SELECT id, option_index FROM poll_votes WHERE poll_id = ? AND anon_id = ?`,
      [pollId, identity.anonId],
    );
  },

  async insertVote({ pollId, anonId, deviceHash, optionIndex }) {
    await execute(
      `INSERT INTO poll_votes (id, poll_id, anon_id, option_index, device_hash) VALUES (?, ?, ?, ?, ?)`,
      [crypto.randomUUID(), pollId, anonId, optionIndex, deviceHash],
    );
  },

  async updateVote(id, optionIndex, deviceHash) {
    await execute(
      `UPDATE poll_votes SET option_index = ?, device_hash = COALESCE(device_hash, ?) WHERE id = ?`,
      [optionIndex, deviceHash, id],
    );
  },

  async adjustOptionCount(pollId, optionIndex, delta) {
    await execute(
      `UPDATE polls
       SET options = jsonb_set(
         options::jsonb,
         array[?::text, 'votes'],
         (COALESCE((options::jsonb #> array[?::text, 'votes'])::text::int, 0) + ?)::text::jsonb
       )
       WHERE id = ?`,
      [optionIndex, optionIndex, delta, pollId],
    );
  },
};
