/**
 * Creates the DOSR claim-model tables:
 *
 *   dosr_pending_claims — one row per accrued DOSR earning event
 *     (poll_vote 5 DOSR / scorecard_share 1 DOSR) tied to a device
 *     hash, unclaimed until an Evote account claims it.
 *   user_accounts — the minimal Evote user accounts (phone number
 *     identity + password) that claiming requires. Evote had no
 *     user accounts before the claim model.
 *
 *   npm run db:dosr-claims
 *
 * The production stores (lib/dosr/claims-store.ts,
 * lib/user-accounts.ts) also run this DDL lazily with
 * CREATE TABLE IF NOT EXISTS, so the app works even if this
 * script has not been run yet — running it is still the tidy
 * path.
 */
const { createPool } = require('@vercel/postgres');
require('dotenv').config({ path: '.env.local' });

const sql = createPool({
  connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL,
});

const DOSR_CLAIMS_TABLE_DDL = `
CREATE TABLE IF NOT EXISTS dosr_pending_claims (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  amount_dosr INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'unclaimed',
  claimed_by TEXT,
  claimed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (device_hash, event_type, ref_id)
);
CREATE INDEX IF NOT EXISTS idx_dosr_claims_device_status
  ON dosr_pending_claims (device_hash, status);
`;

const USER_ACCOUNTS_TABLE_DDL = `
CREATE TABLE IF NOT EXISTS user_accounts (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT,
  password_hash TEXT NOT NULL,
  session_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
`;

async function main() {
  console.log('Creating DOSR claim-model tables...');
  try {
    for (const ddl of [DOSR_CLAIMS_TABLE_DDL, USER_ACCOUNTS_TABLE_DDL]) {
      for (const stmt of ddl.split(';')) {
        const trimmed = stmt.trim();
        if (trimmed) await sql.query(trimmed);
      }
    }
    console.log('✅ dosr_pending_claims and user_accounts are ready.');
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

main();
