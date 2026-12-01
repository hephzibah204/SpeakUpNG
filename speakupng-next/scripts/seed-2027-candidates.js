/**
 * Seeds 2027 Nigerian presidential candidates from INEC's FINAL LIST.
 *
 * Source (authoritative):
 *   https://www.inecnigeria.org/documents/uploads/2026/10/b5af9099-864c-4d5e-924d-e1a2c771c529-final-list-presidential.pdf
 *   Signed: Rose Oriaran-Anthony, Secretary, INEC.
 *
 * This replaces the previous seed, which was based on a BBC Pidgin
 * party-announcement report (31 May 2026) from BEFORE the INEC final
 * list existed. That seed was outdated: it listed rival faction
 * candidates for PDP (Goodluck Jonathan) and LP (two entries), Peter
 * Obi-era assumptions, a wrong YPP candidate (Anita Zugwai-Chukwu),
 * missing running mates, and omitted AA, ADP, APP, BP, DLA, NDP,
 * NRM and ZLP entirely.
 *
 * SN 1 in the INEC PDF is marked "COURT ORDER" and was not legible —
 * it is deliberately not seeded. Do not invent it.
 *
 * Where news summaries differ from the INEC PDF, the PDF wins.
 * Example: PRP running mate = Mohammed Sule (INEC), not Kabiru Rabiu.
 *
 *   npm run db:candidates
 */
const { createPool } = require('@vercel/postgres');
const { randomUUID } = require('crypto');
require('dotenv').config({ path: '.env.local' });

const sql = createPool({
  connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL,
});

const SOURCE_URL = 'https://www.inecnigeria.org/documents/uploads/2026/10/b5af9099-864c-4d5e-924d-e1a2c771c529-final-list-presidential.pdf';

// Keep in sync with lib/inec-2027-presidential.ts
const CANDIDATES_2027 = [
  { name: 'Rufai Adekunle Omo-Aje', party: 'Action Alliance', party_code: 'AA', running_mate: 'Shehu Hussaini' },
  { name: 'Omoyele Sowore', party: 'African Action Congress', party_code: 'AAC', running_mate: 'Haruna Garba Magashi' },
  { name: 'Atiku Abubakar', party: 'African Democratic Congress', party_code: 'ADC', running_mate: 'Chibuike Rotimi Amaechi' },
  { name: 'Aliyu Abbas-Bin', party: 'Action Democratic Party', party_code: 'ADP', running_mate: 'Chinazam Ike' },
  { name: 'Bola Ahmed Tinubu', party: 'All Progressives Congress', party_code: 'APC', running_mate: 'Kashim Shettima' },
  { name: 'Oluseyi Abiodun Makinde', party: 'Allied Peoples Movement', party_code: 'APM', running_mate: 'Musa Lawal Daura' },
  { name: 'Kabiru Yusuf', party: 'Action Peoples Party', party_code: 'APP', running_mate: 'Peace Egobia Ofordile' },
  { name: 'Sunday Adenuga', party: 'Boot Party', party_code: 'BP', running_mate: 'Usman Turaki Mustapha' },
  { name: 'Moses Olusoji Adebisi', party: 'Democratic Leadership Alliance', party_code: 'DLA', running_mate: 'Nafisat Usaku Abubakar' },
  { name: 'Sunday Chibuzo Okereke', party: 'Labour Party', party_code: 'LP', running_mate: 'Hajja Bintu Konto' },
  { name: 'Peter Gregory Obi', party: 'Nigeria Democratic Congress', party_code: 'NDC', running_mate: 'Musa Mohammed Rabiu Kwankwaso' },
  { name: 'Ada Elizabeth Fredrick Okwori', party: 'National Democratic Party', party_code: 'NDP', running_mate: 'Uchenna Anthony Chukwuemeka' },
  { name: 'Nkem Esther Okereke', party: 'National Rescue Movement', party_code: 'NRM', running_mate: 'Nasir Muhammed Sulaiman' },
  { name: 'Sandy Ojang Onor', party: 'Peoples Democratic Party', party_code: 'PDP', running_mate: 'Babangida Umaru' },
  { name: 'Donald Duke', party: "People's Redemption Party", party_code: 'PRP', running_mate: 'Mohammed Sule' },
  { name: 'Adewole Ebenezer Adebayo', party: 'Social Democratic Party', party_code: 'SDP', running_mate: 'Usman Muhammed Bugaje' },
  { name: 'Peter Ada Agada', party: 'Young Progressives Party', party_code: 'YPP', running_mate: 'Patience Ndidi Key' },
  { name: 'Daniel Daberechukwu Nwanyanwu', party: 'Zenith Labour Party', party_code: 'ZLP', running_mate: 'Khalid Hassan' },
];

async function main() {
  console.log('Seeding 2027 presidential candidates from INEC final list...');
  try {
    await sql.query(`
      CREATE TABLE IF NOT EXISTS election_candidates (
        id VARCHAR PRIMARY KEY,
        election_year INTEGER NOT NULL,
        election_type VARCHAR NOT NULL DEFAULT 'presidential',
        state VARCHAR,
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
    await sql.query(`ALTER TABLE election_candidates ADD COLUMN IF NOT EXISTS state VARCHAR`);
    await sql.query(`ALTER TABLE election_candidates ADD COLUMN IF NOT EXISTS status VARCHAR NOT NULL DEFAULT 'expected'`);
    await sql.query(`CREATE INDEX IF NOT EXISTS idx_election_candidates_year ON election_candidates(election_year, election_type, state)`);

    await sql.query(`DELETE FROM election_candidates WHERE election_year = 2027 AND election_type = 'presidential'`);

    for (const c of CANDIDATES_2027) {
      await sql.query(
        `INSERT INTO election_candidates (id, election_year, election_type, candidate_name, party, party_code, running_mate, status, source_url, cleared_at)
         VALUES ($1, 2027, 'presidential', $2, $3, $4, $5, 'confirmed', $6, '2026-09-12')`,
        [randomUUID(), c.name, c.party, c.party_code, c.running_mate, SOURCE_URL]
      );
    }

    console.log(`Seeded ${CANDIDATES_2027.length} INEC-final-list 2027 presidential tickets.`);
  } catch (err) {
    console.error('Seeding failed:', err);
    process.exitCode = 1;
  } finally {
    await sql.end();
  }
}

main();
