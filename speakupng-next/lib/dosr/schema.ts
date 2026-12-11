/**
 * DDL for the DOSR claim-model tables (Neon Postgres). The same
 * statements ship as a runnable migration in
 * scripts/add-dosr-claims-accounts.js; the production stores also
 * run them lazily (CREATE TABLE IF NOT EXISTS) so a deploy can
 * never serve a route whose tables are missing.
 */

export const DOSR_CLAIMS_TABLE_DDL = `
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

export const USER_ACCOUNTS_TABLE_DDL = `
CREATE TABLE IF NOT EXISTS user_accounts (
  id TEXT PRIMARY KEY,
  phone TEXT NOT NULL UNIQUE,
  name TEXT,
  password_hash TEXT NOT NULL,
  session_version INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS session_version INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_accounts ADD COLUMN IF NOT EXISTS phone_verified_at TIMESTAMPTZ;
`;
