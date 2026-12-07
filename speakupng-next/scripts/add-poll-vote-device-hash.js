/**
 * Adds poll_votes.device_hash (nullable) so a poll vote can carry
 * the voter's device fingerprint alongside anon_id. The fingerprint
 * is the identity used for DOSR Vote & Earn (first vote per poll)
 * and for finding a voter's existing vote when they change it.
 *
 *   npm run db:poll-device-hash
 *
 * NOT run against production as part of the DOSR wiring change —
 * run it before deploying the vote-flow change that writes the
 * column.
 */
const { createPool } = require('@vercel/postgres');
require('dotenv').config({ path: '.env.local' });

const sql = createPool({
  connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL,
});

async function main() {
  console.log('Adding device_hash to poll_votes...');
  try {
    await sql.query(`
      ALTER TABLE poll_votes ADD COLUMN IF NOT EXISTS device_hash VARCHAR;
      CREATE INDEX IF NOT EXISTS idx_poll_votes_device ON poll_votes(poll_id, device_hash);
    `);
    console.log('✅ poll_votes.device_hash added successfully.');
  } catch (err) {
    console.error('❌ Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

main();
