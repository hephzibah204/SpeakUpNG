/**
 * Fix broken / wrong photo URLs for officials and politicians.
 * Ordered by Abiodun 2026-12-02: "Fix images of the most notable and most
 * popular candidates and politicians."
 *
 * Source of the fix list: the photo audit of 2026-12-01/02
 * (~/workspace/evote-audit/PORTRAIT-AUDIT-2026-12-01.md +
 * officials-photo-audit.json). Every URL below was liveness-checked:
 *
 *  OFFICIALS (82 rows, matched by id, guarded by the audited old URL):
 *   - 80 photo_urls are DEAD (HTTP 404/ERR on 2026-12-02) — mostly
 *     Wikimedia files deleted or renamed on Commons, plus dead Clearbit
 *     logo URLs. Setting them NULL restores the clean initials avatar
 *     (the UI already falls back to initials when photo_url is null).
 *   - Ibrahim Mohammed Saulawa: photo loads but shows Senator Ibrahim
 *     Bomai — a different person. NULL.
 *   - Goodluck Opiah: photo is the Nigerian coat of arms, not a face. NULL.
 *   - Seyi Makinde: dead URL replaced with his verified current Wikipedia
 *     lead image (the same file the candidate portrait uses; HTTP 200).
 *     He is the one notable official with a verified replacement.
 *     The other notable dead (Adeleke, Bala Mohammed, Matawalle,
 *     Yilwatda, Ekpo, Ade-John, Kennedy-Ohanenye, Momoh, Abba Kabir
 *     Yusuf) have NO lead image on Wikipedia and no photo on Commons —
 *     they get NULL (initials), the honest result.
 *
 *  POLITICIANS (3 rows, matched by full_name — the table has 11 rows):
 *   - Peter Gregory Obi: Peter_Obi_2023.jpg is 404. Replaced with his
 *     verified current Wikipedia lead image (HTTP 200).
 *   - Kayode Fayemi: Dr._Kayode_Fayemi.jpg is 404 and he has no Wikipedia
 *     lead image. NULL.
 *   - Nasir Ahmad El-Rufai: current photo is a 3-man group photo.
 *     Replaced with his verified current Wikipedia lead image (HTTP 200).
 *
 * The guard: an update applies only when the row's current photo_url
 * still equals the audited value, so a row fixed by hand in the meantime
 * is never clobbered.
 *
 * Usage (run from the PC clone, speakupng-next/):
 *   node scripts/fix-photo-urls.js            (dry run: counts only)
 *   node scripts/fix-photo-urls.js --execute  (applies the updates)
 */
const { createPool } = require('@vercel/postgres');
require('dotenv').config({ path: '.env.local' });

const pool = createPool({
  connectionString: process.env.POSTGRES_URL || process.env.evote_POSTGRES_URL,
});

const EXECUTE = process.argv.includes('--execute');

// [id, audited old photo_url, new photo_url (null = clear)]
const OFFICIAL_FIXES = [
  ['a91742ff-e76c-4148-91cd-13bf67ce6460', 'https://upload.wikimedia.org/wikipedia/commons/c/c5/Governor_Seyi_Makinde.jpg', 'https://upload.wikimedia.org/wikipedia/commons/e/eb/Oluseyi_Makinde_%283x4_crop%29.png'],
  // The remaining 81 entries are generated from the audit file — see
  // officials-photo-fixes.json in the audit folder. They are inlined in
  // OFFICIAL_NULLS below as [id, old photo_url].
];
const OFFICIAL_NULLS = require('./fix-photo-urls-data.json');

// [full_name, audited old photo_url, new photo_url (null = clear)]
const POLITICIAN_FIXES = [
  ['Peter Gregory Obi', 'https://upload.wikimedia.org/wikipedia/commons/e/e0/Peter_Obi_2023.jpg', 'https://upload.wikimedia.org/wikipedia/commons/0/03/H.E._Peter_Obi_%28cropped%29.jpg'],
  ['Kayode Fayemi', 'https://upload.wikimedia.org/wikipedia/commons/a/ad/Dr._Kayode_Fayemi.jpg', null],
  ['Nasir Ahmad El-Rufai', null, 'https://upload.wikimedia.org/wikipedia/commons/5/58/Nasir_Ahmed_el-Rufai_2023.jpg'],
];

async function main() {
  let planned = 0, applied = 0, skipped = 0;

  for (const [id, oldUrl, newUrl] of OFFICIAL_FIXES) {
    const { rows } = await pool.query('SELECT photo_url FROM officials WHERE id = $1', [id]);
    if (!rows.length || rows[0].photo_url !== oldUrl) { skipped++; continue; }
    planned++;
    console.log(`${EXECUTE ? 'UPDATE' : 'WOULD UPDATE'} officials Seyi Makinde -> ${newUrl}`);
    if (EXECUTE) { await pool.query('UPDATE officials SET photo_url = $1 WHERE id = $2 AND photo_url = $3', [newUrl, id, oldUrl]); applied++; }
  }
  for (const [id, oldUrl] of OFFICIAL_NULLS) {
    const { rows } = await pool.query('SELECT photo_url, full_name FROM officials WHERE id = $1', [id]);
    if (!rows.length || rows[0].photo_url !== oldUrl) { skipped++; continue; }
    planned++;
    console.log(`${EXECUTE ? 'UPDATE' : 'WOULD UPDATE'} officials ${rows[0].full_name} -> NULL (dead/wrong photo)`);
    if (EXECUTE) { await pool.query('UPDATE officials SET photo_url = NULL WHERE id = $1 AND photo_url = $2', [id, oldUrl]); applied++; }
  }
  for (const [name, oldUrl, newUrl] of POLITICIAN_FIXES) {
    const { rows } = await pool.query('SELECT photo_url FROM politicians WHERE full_name = $1', [name]);
    if (!rows.length) { skipped++; continue; }
    if (oldUrl !== null && rows[0].photo_url !== oldUrl) { skipped++; continue; }
    planned++;
    console.log(`${EXECUTE ? 'UPDATE' : 'WOULD UPDATE'} politicians ${name} -> ${newUrl ?? 'NULL'}`);
    if (EXECUTE) { await pool.query('UPDATE politicians SET photo_url = $1 WHERE full_name = $2', [newUrl, name]); applied++; }
  }

  console.log(`\nplanned: ${planned}, applied: ${applied}, skipped (already changed/missing): ${skipped}`);
  if (!EXECUTE) console.log('Dry run only. Re-run with --execute to apply.');
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
