import { randomUUID } from "crypto";
import { execute, queryAll, queryFirst, queryRun } from "@/lib/db";
import type { DosrClaimsStore, PendingClaim } from "./claims";
import type { DosrEventType } from "./rules";
import { DOSR_CLAIMS_TABLE_DDL } from "./schema";

/**
 * Production DosrClaimsStore backed by lib/db (Neon Postgres).
 * The table DDL runs lazily once per process (idempotent) so the
 * claim routes work even before the migration script is run.
 */

let ensured: Promise<void> | null = null;

function ensureTable(): Promise<void> {
  if (!ensured) {
    ensured = (async () => {
      for (const stmt of DOSR_CLAIMS_TABLE_DDL.split(";")) {
        const sql = stmt.trim();
        if (sql) await execute(sql);
      }
    })().catch((err) => {
      ensured = null;
      throw err;
    });
  }
  return ensured;
}

interface ClaimRow {
  id: string;
  device_hash: string;
  event_type: DosrEventType;
  ref_id: string;
  amount_dosr: number | string;
  status: "unclaimed" | "claimed";
  claimed_by: string | null;
  claimed_at: string | null;
}

function toClaim(row: ClaimRow): PendingClaim {
  return {
    id: row.id,
    deviceHash: row.device_hash,
    eventType: row.event_type,
    refId: row.ref_id,
    amountDosr: Number(row.amount_dosr),
    status: row.status,
    claimedBy: row.claimed_by,
    claimedAt: row.claimed_at,
  };
}

export const dosrClaimsStore: DosrClaimsStore = {
  async insertClaim({ deviceHash, eventType, refId, amountDosr }) {
    await ensureTable();
    const res = await queryRun(
      `INSERT INTO dosr_pending_claims (id, device_hash, event_type, ref_id, amount_dosr)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (device_hash, event_type, ref_id) DO NOTHING`,
      [randomUUID(), deviceHash, eventType, refId, amountDosr],
    );
    return res.changes > 0 ? "inserted" : "duplicate";
  },

  async countByDeviceAndType(deviceHash, eventType) {
    await ensureTable();
    const row = await queryFirst<{ count: string }>(
      `SELECT COUNT(*) AS count FROM dosr_pending_claims WHERE device_hash = ? AND event_type = ?`,
      [deviceHash, eventType],
    );
    return Number(row?.count ?? 0);
  },

  async listUnclaimed(deviceHash) {
    await ensureTable();
    const rows = await queryAll<ClaimRow>(
      `SELECT id, device_hash, event_type, ref_id, amount_dosr, status, claimed_by, claimed_at
       FROM dosr_pending_claims
       WHERE device_hash = ? AND status = 'unclaimed'
       ORDER BY created_at ASC`,
      [deviceHash],
    );
    return rows.map(toClaim);
  },

  async markClaimed(id, accountId) {
    await ensureTable();
    await execute(
      `UPDATE dosr_pending_claims
       SET status = 'claimed', claimed_by = ?, claimed_at = now()
       WHERE id = ? AND status = 'unclaimed'`,
      [accountId, id],
    );
  },
};

/** Prizes this account has claimed, newest first — the dashboard's local DOSR activity. */
export async function listClaimedByAccount(accountId: string): Promise<PendingClaim[]> {
  await ensureTable();
  const rows = await queryAll<ClaimRow>(
    `SELECT id, device_hash, event_type, ref_id, amount_dosr, status, claimed_by, claimed_at
     FROM dosr_pending_claims
     WHERE claimed_by = ? AND status = 'claimed'
     ORDER BY claimed_at DESC NULLS LAST, created_at DESC`,
    [accountId],
  );
  return rows.map(toClaim);
}

/**
 * How many prizes this account has claimed. A claim is the only
 * way DOSR is ever earned to an account, so a count above zero
 * means the partner API has bound (account id → phone) — the
 * fact the dashboard's phone-change rule keys off.
 */
export async function countClaimedByAccount(accountId: string): Promise<number> {
  await ensureTable();
  const row = await queryFirst<{ count: string }>(
    `SELECT COUNT(*) AS count FROM dosr_pending_claims WHERE claimed_by = ? AND status = 'claimed'`,
    [accountId],
  );
  return Number(row?.count ?? 0);
}
