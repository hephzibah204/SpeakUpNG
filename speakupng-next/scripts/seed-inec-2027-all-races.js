/**
 * Seeds INEC-confirmed 2027 candidates for governorship, senate, reps and
 * assembly from the parsed INEC final lists in lib/inec-2027/*.json
 * (produced by scripts/inec-ingest/inec_ingest.py — see its README).
 *
 * Presidential is NOT handled here: use scripts/seed-2027-candidates.js.
 *
 * Delete safety (important):
 *  - Rows are deleted per race type AND per state, and only rows with
 *    status='confirmed', and only for states that are actually present in
 *    that race's JSON file. A state we did not parse is never touched.
 *  - Governorship deletes are per-state for the same reason: each state's
 *    INEC PDF is ingested independently.
 *
 * Data notes:
 *  - candidate_name / running_mate are in the order INEC prints them
 *    (surname first), title-cased. Token order is INEC's; it was not
 *    re-ordered by guesswork.
 *  - Every row carries the source_url of the INEC state PDF it came from.
 *
 *   npm:  node scripts/seed-inec-2027-all-races.js [--race governorship]
 */
const { createPool } = require('@vercel/postgres');
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '.env.local' });

const sql = createPool({
  connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL,
});

const RACES = {
  governorship: 'governorship.json',
  senate: 'senate.json',
  reps: 'reps.json',
  assembly: 'assembly.json',
};

function loadRace(race) {
  const file = path.join(__dirname, '..', 'lib', 'inec-2027', RACES[race]);
  if (!fs.existsSync(file)) {
    console.log(`Skipping ${race}: ${file} not found (race not ingested yet).`);
    return [];
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

async function seedRace(race) {
  const rows = loadRace(race);
  if (!rows.length) return 0;
  const states = [...new Set(rows.map((r) => r.state))].sort();
  // Per-state delete of confirmed rows only, for states present in the data.
  for (const state of states) {
    await sql.query(
      `DELETE FROM election_candidates
       WHERE election_year = 2027 AND election_type = $1 AND state = $2 AND status = 'confirmed'`,
      [race, state]
    );
  }
  let count = 0;
  for (const r of rows) {
    await sql.query(
      `INSERT INTO election_candidates
         (id, election_year, election_type, state, district, candidate_name, party, party_code, running_mate, status, source_url, cleared_at)
       VALUES ($1, 2027, $2, $3, $4, $5, $6, $7, $8, 'confirmed', $9, '2026-09-12')`,
      [randomUUID(), race, r.state, r.district || null, r.candidate_name,
       r.party, r.party_code, r.running_mate || null, r.source_url || '']
    );
    count++;
  }
  console.log(`Seeded ${count} INEC ${race} candidates across ${states.length} states.`);
  return count;
}

async function main() {
  const raceArg = process.argv.includes('--race')
    ? process.argv[process.argv.indexOf('--race') + 1]
    : null;
  const races = raceArg ? [raceArg] : Object.keys(RACES);
  try {
    await sql.query(`
      CREATE TABLE IF NOT EXISTS election_candidates (
        id VARCHAR PRIMARY KEY,
        election_year INTEGER NOT NULL,
        election_type VARCHAR NOT NULL DEFAULT 'presidential',
        state VARCHAR,
        district VARCHAR,
        candidate_name VARCHAR NOT NULL,
        party VARCHAR NOT NULL,
        party_code VARCHAR,
        running_mate VARCHAR,
        status VARCHAR NOT NULL DEFAULT 'expected' CHECK (status IN ('confirmed','expected')),
        official_id VARCHAR REFERENCES officials(id) ON DELETE SET NULL,
        politician_id VARCHAR REFERENCES politicians(id) ON DELETE SET NULL,
        source_url TEXT NOT NULL,
        cleared_at DATE,
        created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
      );
    `);
    await sql.query(`ALTER TABLE election_candidates ADD COLUMN IF NOT EXISTS district VARCHAR`);
    let total = 0;
    for (const race of races) total += await seedRace(race);
    console.log(`Done. Total INEC rows seeded: ${total}`);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

main();
