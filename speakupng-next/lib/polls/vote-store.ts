import { execute, queryFirst } from "@/lib/db";
import type { PollVoteRow, PollVoteStore } from "./vote-logic";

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
