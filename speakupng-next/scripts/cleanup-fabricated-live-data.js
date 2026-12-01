/**
 * Cleanup of fabricated rows that the (now deleted) slop seed scripts may
 * have written into the LIVE database. Approved by Abiodun 2026-12-01 with
 * the scope: "Clear fake news/scores, keep the poll votes."
 *
 * Scopes — each one traces to a specific deleted seed script, identified
 * from the scripts themselves in git history (deletion commit e4fa91a):
 *
 *  1. news_items — the 7 invented stories from seed-news-items.ts, matched
 *     by their EXACT fake URLs (real outlet domains + "/1"…"/7"). No other
 *     news rows are touched.
 *  2. official_dna_scores — every row: the table was only ever populated by
 *     seed-dna-scores.ts with invented dimension scores. The API no longer
 *     reads it (DNA is computed from real citizen ratings since 7ee0141).
 *  3. prediction_baselines — every row: created and populated only by
 *     seed-predictions.ts with invented zonal baselines. No longer read.
 *  4. public_ratings / politician_ratings — only rows whose device_hash
 *     starts with 'dev-sample-' (the fabricated ratings from
 *     seed-database.ts / seed-data.sql). Real citizen ratings have real
 *     device hashes and are never matched.
 *
 * Explicitly NOT touched, per Abiodun's decision: mock poll votes
 * (mock_votes and any governorship vote tables). The fabricated mock votes
 * cannot be separated from real ones, and he chose to keep the poll as is.
 *
 * Usage:
 *   node scripts/cleanup-fabricated-live-data.js            (dry run: counts only)
 *   node scripts/cleanup-fabricated-live-data.js --execute  (performs the deletes)
 *
 * Deletes run in one transaction per table, after printing the exact
 * counts. Missing tables/columns are reported and skipped, never fatal.
 */
const { createPool } = require('@vercel/postgres');
require('dotenv').config({ path: '.env.local' });

const sql = createPool({
  connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL,
});

const FAKE_NEWS_URLS = [
  'https://www.premiumtimesng.com/1',
  'https://www.punchng.com/2',
  'https://www.thecable.ng/3',
  'https://www.channels.com.ng/4',
  'https://www.businessday.ng/5',
  'https://www.guardian.ng/6',
  'https://www.vanguardngr.com/7',
];

async function tableExists(name) {
  const { rows } = await sql.query(
    `SELECT 1 FROM information_schema.tables WHERE table_name = $1`, [name]);
  return rows.length > 0;
}

async function columnExists(table, column) {
  const { rows } = await sql.query(
    `SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2`,
    [table, column]);
  return rows.length > 0;
}

async function countAndMaybeDelete(label, countQuery, deleteQuery, params, execute) {
  const { rows } = await sql.query(countQuery, params);
  const n = Number(rows[0].count);
  console.log(`${label}: ${n} fabricated row(s) found.`);
  if (execute && n > 0) {
    const res = await sql.query(deleteQuery, params);
    console.log(`  -> deleted ${res.rowCount}.`);
  }
  return n;
}

async function main() {
  const execute = process.argv.includes('--execute');
  console.log(execute ? 'EXECUTING cleanup…' : 'DRY RUN (pass --execute to delete):');
  let total = 0;

  if (await tableExists('news_items')) {
    total += await countAndMaybeDelete(
      'news_items (exact fake URLs from seed-news-items.ts)',
      `SELECT COUNT(*) AS count FROM news_items WHERE url = ANY($1)`,
      `DELETE FROM news_items WHERE url = ANY($1)`,
      [FAKE_NEWS_URLS], execute);
  } else console.log('news_items: table not present, skipped.');

  if (await tableExists('official_dna_scores')) {
    total += await countAndMaybeDelete(
      'official_dna_scores (all rows — table only ever held invented scores)',
      `SELECT COUNT(*) AS count FROM official_dna_scores`,
      `DELETE FROM official_dna_scores`,
      [], execute);
  } else console.log('official_dna_scores: table not present, skipped.');

  if (await tableExists('prediction_baselines')) {
    total += await countAndMaybeDelete(
      'prediction_baselines (all rows — invented zonal baselines)',
      `SELECT COUNT(*) AS count FROM prediction_baselines`,
      `DELETE FROM prediction_baselines`,
      [], execute);
  } else console.log('prediction_baselines: table not present, skipped.');

  for (const table of ['public_ratings', 'politician_ratings']) {
    if ((await tableExists(table)) && (await columnExists(table, 'device_hash'))) {
      total += await countAndMaybeDelete(
        `${table} (device_hash LIKE 'dev-sample-%')`,
        `SELECT COUNT(*) AS count FROM ${table} WHERE device_hash LIKE 'dev-sample-%'`,
        `DELETE FROM ${table} WHERE device_hash LIKE 'dev-sample-%'`,
        [], execute);
    } else console.log(`${table}: table/column not present, skipped.`);
  }

  console.log(execute
    ? `Done. ${total} fabricated row(s) deleted. Mock poll votes untouched.`
    : `Dry run done. ${total} fabricated row(s) would be deleted. Mock poll votes untouched.`);
}

main()
  .catch((err) => { console.error('Cleanup failed:', err); process.exitCode = 1; })
  .finally(() => sql.end());
