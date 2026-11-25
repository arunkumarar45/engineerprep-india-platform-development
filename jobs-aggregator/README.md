# EngineerPrep India — Automated Job Aggregator

A free, modular Python pipeline that discovers, filters, deduplicates, and publishes fresher-friendly job listings from multiple legitimate public sources into the EngineerPrep India platform.

---

## Architecture

```
jobs-aggregator/
├── config.py          # All configurable rules (experience, location, sources)
├── logger.py          # Structured logging (console + file per run)
├── scheduler.py       # Main pipeline orchestrator (entry point)
├── requirements.txt
├── sources/           # Source adapters (one file per source)
│   ├── base.py        # RawJob dataclass + BaseSource ABC
│   ├── remotive.py    # Remotive API (free, no key)
│   ├── arbeitnow.py   # Arbeitnow API (free, no key)
│   ├── remoteok.py    # RemoteOK API (free, 1 req/min limit)
│   ├── jobicy.py      # Jobicy API (free, no key)
│   ├── greenhouse.py  # Greenhouse ATS public feeds
│   └── lever.py       # Lever ATS public feeds
├── pipeline/          # Processing stages
│   ├── normalizer.py  # RawJob → flat dict (HTML strip, location alias, short desc)
│   ├── filter.py      # Experience / age / India-relevance filters
│   ├── classifier.py  # Role category + tag extraction
│   ├── dedup.py       # SHA-256 hash-based duplicate detection
│   ├── validator.py   # Structural URL validation
│   └── expiry.py      # Job freshness checks (FRESH / STALE / EXPIRED)
├── db/
│   ├── connection.py  # psycopg2 connection (parses DATABASE_URL)
│   └── writer.py      # DB insert / expire / count queries
├── logos/
│   └── fetcher.py     # Google favicon service (no API key)
├── migrations/
│   └── 001_aggregator_columns.sql   # Schema migration (local DB)
├── tests/
│   ├── test_filter.py
│   ├── test_dedup.py
│   └── test_normalizer.py
└── reports/           # JSON run reports (gitignored)
```

---

## Free Sources

| Source | API URL | Rate Limit | Key Required |
|---|---|---|---|
| Remotive | `remotive.com/api/remote-jobs` | None stated | No |
| Arbeitnow | `arbeitnow.com/api/job-board-api` | None stated | No |
| RemoteOK | `remoteok.com/api` | 1 req/min | No |
| Jobicy | `jobicy.com/api/v2/remote-jobs` | None stated | No |
| Greenhouse ATS | `boards-api.greenhouse.io/v1/boards/{co}/jobs` | Per-company | No |
| Lever ATS | `api.lever.co/v0/postings/{co}` | Per-company | No |

---

## Local Development Setup

```bash
# 1. Install Python dependencies
cd jobs-aggregator
pip install -r requirements.txt

# 2. Run all tests
python -m pytest tests/ -v

# 3. Dry-run (no DB writes — safe to run anytime)
python scheduler.py --dry-run

# 4. Dry-run a single source
python scheduler.py --dry-run --source=remotive

# 5. Live run (writes PENDING jobs to local DB only)
python scheduler.py
```

> **Note:** Live runs write jobs with `status=PENDING` and `is_aggregated=true`.
> These are hidden from the public Jobs page until `verification_status='VERIFIED'` is set.

---

## Configuration

All rules are in `config.py`. Key settings:

| Setting | Default | Description |
|---|---|---|
| `MAX_EXPERIENCE_YEARS` | 3 | Reject jobs requiring more than this |
| `MAX_JOB_AGE_DAYS` | 45 | Reject jobs older than this |
| `STALE_AFTER_DAYS` | 30 | Mark stale but keep |
| `EXPIRY_DAYS` | 60 | Auto-close aggregated jobs after this |
| `GREENHOUSE_COMPANIES` | List | Company slugs for Greenhouse ATS |
| `LEVER_COMPANIES` | List | Company slugs for Lever ATS |
| `SOURCES_ENABLED` | Dict | Toggle any source on/off |

---

## Job Lifecycle

```
Source API → RawJob → Normalize → Filter → Classify → Dedup → Validate → DB (PENDING)
                                                                              ↓
                                                                   Admin approves → OPEN → Public
                                                                   OR auto-verified  → OPEN → Public
```

Aggregated jobs are stored with:
- `status = 'PENDING'` → hidden from public
- `is_aggregated = true` → identifies source
- `verification_status = 'PENDING_VALIDATION'` → needs review

They become visible when `verification_status = 'VERIFIED'` AND `status = 'OPEN'`.

---

## GitHub Actions Scheduler (after approval only)

After deployment approval, a workflow at `.github/workflows/jobs-aggregator.yml` will run the pipeline every 6 hours using a free GitHub Actions runner. The workflow:
1. Checks out the repo
2. Installs Python deps
3. Runs `python jobs-aggregator/scheduler.py`
4. Commits updated job data (if any)

---

## Legal

- All sources are accessed via their **public APIs** with no login, CAPTCHA bypass, or ToS violation.
- RemoteOK rate limit (1 req/min) is strictly respected.
- Jobs are attributed to their original source with direct application links.
- The platform does not collect application fees or guarantee employment.
- Full disclaimer is displayed on the public Jobs page.

---

## Deployment (DO NOT deploy until approved)

See Phase 15 in the [Jobs Aggregator Plan](../brain/Jobs-Aggregator-Plan.md).
