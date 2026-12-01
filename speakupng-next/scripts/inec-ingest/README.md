# INEC 2027 Ingest Pipeline

Repeatable ingestion of INEC's official final candidate lists for the 2027
general elections into Evote.ng's `election_candidates` data.

## Sources (INEC, authoritative)

| Race | Index page | PDFs |
|---|---|---|
| Governorship | `https://www.inecnigeria.org/press/updated-final-list-of-candidates-for-2027-governorship-election` | 28 state PDFs |
| Senate | `https://www.inecnigeria.org/press/updated-list-of-candidates-for-2027-senatorial-district-elections` | 37 state PDFs |
| House of Reps | `https://www.inecnigeria.org/press/updated-list-of-candidates-for-jan-2027-national-assembly-elections` | 36 state PDFs |
| State Assembly | `https://www.inecnigeria.org/press/final-list-of-candidates-for-2027-state-houses-of-assembly-elections` (linked from `/elections/2027-general-elections-update`) | 1 combined PDF: `/documents/2027 FINAL LIST - STATE HOUSES OF ASSEMBLY (1).pdf` |
| Presidential (fixture) | `…/documents/uploads/2026/10/b5af9099-…-final-list-presidential.pdf` | 1 |

The press pages are Nuxt SSR — the PDF `href`s are in the raw HTML, so the
fetcher is plain `curl` + regex (environment proxy via `HTTPS_PROXY`).
PDF pattern: `/documents/uploads/2026/10/<uuid>-final-list-<state>-<race>.pdf`.

## Run

```bash
cd speakupng-next/scripts/inec-ingest
PYTHONPATH=~/workspace/tools/pylibs python3 inec_ingest.py fetch     # indexes + PDFs -> ~/workspace/evote-audit/inec-pdfs/
PYTHONPATH=~/workspace/tools/pylibs python3 inec_ingest.py fixtures  # parser must reproduce the verified presidential (18) + Rivers governorship (19) lists
PYTHONPATH=~/workspace/tools/pylibs python3 inec_ingest.py parse     # -> lib/inec-2027/*.json + review files + stats
# then, from speakupng-next/ (needs POSTGRES_URL in .env.local):
node scripts/seed-inec-2027-all-races.js
```

Requires `pdftotext` (poppler) for manual inspection and PyMuPDF
(`pymupdf` in `~/workspace/tools/pylibs`) for parsing.

## Parsing rules (conservative by design)

- Column-aware parsing with PyMuPDF word coordinates: the table header on
  each page defines the NAME / PARTY / CONSTITUENCY column boundaries;
  wrapped name and constituency fragments on following lines are collected
  from their columns only (qualification text, watermarks and position
  wraps are ignored).
- A row is emitted only when party code, candidate name (≥2 tokens),
  age/gender, and — for governorship/presidential — the deputy, and — for
  senate/reps/assembly — the constituency are all confidently parsed.
- Anything else (e.g. `COURT ORDER` rows with no name, split rows) goes to
  `~/workspace/evote-audit/inec-review-<race>.json` with its raw text.
  Nothing is guessed.
- Names keep INEC's printed token order (surname first), title-cased.
- The seed script deletes only `status='confirmed'` rows, per race type
  **and per state present in the JSON**, then inserts with
  `status='confirmed'` and the per-state INEC `source_url`.

## Outputs

- `speakupng-next/lib/inec-2027/governorship.json | senate.json | reps.json | assembly.json`
- `speakupng-next/scripts/seed-inec-2027-all-races.js`
- `~/workspace/evote-audit/INEC-INGEST-REPORT.md` (coverage report)
- `~/workspace/evote-audit/inec-review-<race>.json`, `inec-stats.json`, `inec-manifest.json`
