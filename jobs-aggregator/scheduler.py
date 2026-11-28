#!/usr/bin/env python3
"""
EngineerPrep India — Automated Job Aggregation Pipeline
========================================================
Run modes:
  python scheduler.py                   # Full live run (inserts to local DB)
  python scheduler.py --dry-run         # Fetch + filter + report, no DB writes
  python scheduler.py --source=remotive # Run only one source
  python scheduler.py --dry-run --source=arbeitnow

The pipeline:
  1. Fetch raw jobs from each enabled source
  2. Normalize to flat dict
  3. Filter (experience, age, India-relevance)
  4. Classify category + extract tags
  5. Deduplicate (hash-based)
  6. Validate (structural check)
  7. Write to local DB with status=PENDING (hidden from public)
  8. Expire old stale jobs
  9. Print + save report
"""
from __future__ import annotations

import sys
import os
import json
import argparse
from datetime import datetime, timezone

# Ensure jobs-aggregator/ is on the path regardless of CWD
sys.path.insert(0, os.path.dirname(__file__))

from logger import get_logger
from config import SOURCES_ENABLED, EXPIRY_DAYS
from sources.remotive import RemotiveSource
from sources.arbeitnow import ArbeitnowSource
from sources.remoteok import RemoteOKSource
from sources.jobicy import JobicySource
from sources.greenhouse import GreenhouseSource
from sources.lever import LeverSource
from sources.internshala import InternshalaSource
from sources.linkedin import LinkedInSource
from pipeline.normalizer import normalize_job
from pipeline.filter import filter_job
from pipeline.classifier import classify_category, extract_tags
from pipeline.dedup import make_dedup_hash, is_duplicate
from pipeline.validator import validate_job
from pipeline.expiry import get_job_freshness
from db.writer import (
    load_existing_hashes,
    upsert_job,
    expire_old_jobs,
    get_aggregated_counts,
)

log = get_logger("scheduler")

ALL_SOURCES = [
    RemotiveSource(),
    ArbeitnowSource(),
    RemoteOKSource(),
    JobicySource(),
    GreenhouseSource(),
    LeverSource(),
    InternshalaSource(),
    LinkedInSource(),
]


def run_pipeline(dry_run: bool = False, only_source: str | None = None) -> dict:
    start = datetime.now(timezone.utc)
    log.info("=" * 60)
    log.info(f"EngineerPrep India — Job Aggregator Pipeline")
    log.info(f"Mode: {'DRY RUN (no DB writes)' if dry_run else 'LIVE'}")
    log.info(f"Started: {start.isoformat()}")
    log.info("=" * 60)

    report: dict = {
        "run_at": start.isoformat(),
        "dry_run": dry_run,
        "only_source": only_source,
        "sources": {},
        "totals": {
            "fetched": 0,
            "rejected_missing_fields": 0,
            "rejected_senior": 0,
            "rejected_too_old": 0,
            "rejected_not_india": 0,
            "rejected_duplicate": 0,
            "inserted": 0,
            "skipped_existing": 0,
            "expired": 0,
        },
    }

    # Load existing hashes to avoid re-inserting known jobs
    existing_hashes: set = set()
    if not dry_run:
        try:
            existing_hashes = load_existing_hashes()
            log.info(f"Loaded {len(existing_hashes)} existing dedup hashes from DB")
        except Exception as e:
            log.error(f"Could not load existing hashes: {e}")
            log.warning("Proceeding without existing hash check — duplicates may be re-attempted")

    # Track hashes seen in this run (cross-source dedup)
    session_hashes: set = set()

    for source in ALL_SOURCES:
        src_name = source.source_name

        if only_source and src_name.lower() != only_source.lower():
            continue

        if not source.is_enabled():
            log.info(f"[{src_name}] Disabled in config — skipping")
            continue

        src_report: dict = {
            "fetched": 0, "inserted": 0, "rejected": 0,
            "skip_existing": 0, "errors": [],
        }

        # ── Fetch ───────────────────────────────────────────────────────
        try:
            log.info(f"\n[{src_name}] Fetching...")
            raw_jobs = source.fetch()
            src_report["fetched"] = len(raw_jobs)
            report["totals"]["fetched"] += len(raw_jobs)
            log.info(f"[{src_name}] Fetched {len(raw_jobs)} raw jobs")
        except Exception as e:
            log.error(f"[{src_name}] Source fetch FAILED: {e}")
            src_report["errors"].append(str(e))
            report["sources"][src_name] = src_report
            continue

        # ── Process each job ────────────────────────────────────────────
        for raw in raw_jobs:
            try:
                # 1. Normalize
                job = normalize_job(raw)

                # 2. Filter
                keep, reason, exp_cat = filter_job(job)
                if not keep:
                    src_report["rejected"] += 1
                    if reason == "senior_role":
                        report["totals"]["rejected_senior"] += 1
                    elif reason == "too_old":
                        report["totals"]["rejected_too_old"] += 1
                    elif reason == "not_india_relevant":
                        report["totals"]["rejected_not_india"] += 1
                    else:
                        report["totals"]["rejected_missing_fields"] += 1
                    continue

                # 3. Enrich with classification
                job["experience_category"] = exp_cat
                job["job_category"] = classify_category(job)
                job["tags"] = extract_tags(job)
                job["dedup_hash"] = make_dedup_hash(
                    job.get("company", ""),
                    job.get("title", ""),
                    job.get("location", ""),
                )

                # 4. Dedup
                h = job["dedup_hash"]
                if is_duplicate(h, existing_hashes | session_hashes):
                    src_report["skip_existing"] += 1
                    report["totals"]["rejected_duplicate"] += 1
                    continue
                session_hashes.add(h)

                # 5. Structural validation
                valid, v_status = validate_job(job)
                if not valid:
                    src_report["rejected"] += 1
                    report["totals"]["rejected_missing_fields"] += 1
                    continue

                # 6. Freshness check (informational only at insert time)
                freshness = get_job_freshness(job.get("posted_at"))
                if freshness == "EXPIRED":
                    src_report["rejected"] += 1
                    report["totals"]["rejected_too_old"] += 1
                    continue

                # 7. Insert (or dry-run log)
                if dry_run:
                    log.info(
                        f"  [DRY] {job['company']} — {job['title']} "
                        f"| {job['location']} | {exp_cat} | {job['job_category']}"
                    )
                    src_report["inserted"] += 1
                    report["totals"]["inserted"] += 1
                else:
                    inserted = upsert_job(job)
                    if inserted:
                        existing_hashes.add(h)
                        src_report["inserted"] += 1
                        report["totals"]["inserted"] += 1
                        log.info(
                            f"  + {job['company']} — {job['title']} "
                            f"({job['location']}, {exp_cat})"
                        )
                    else:
                        src_report["skip_existing"] += 1
                        report["totals"]["skipped_existing"] += 1

            except Exception as e:
                log.error(f"[{src_name}] Job processing error: {e}")
                src_report["errors"].append(str(e))

        report["sources"][src_name] = src_report
        log.info(
            f"[{src_name}] Done — inserted: {src_report['inserted']}, "
            f"rejected: {src_report['rejected']}, skipped: {src_report['skip_existing']}"
        )

    # ── Expire old jobs ─────────────────────────────────────────────────
    if not dry_run:
        try:
            expired = expire_old_jobs(EXPIRY_DAYS)
            report["totals"]["expired"] = expired
        except Exception as e:
            log.error(f"Expiry step failed: {e}")

    # ── DB counts ───────────────────────────────────────────────────────
    if not dry_run:
        try:
            report["db_counts"] = get_aggregated_counts()
        except Exception as e:
            log.warning(f"Could not load DB counts: {e}")
            report["db_counts"] = {}
    else:
        report["db_counts"] = {}

    # ── Finish ──────────────────────────────────────────────────────────
    end = datetime.now(timezone.utc)
    report["duration_seconds"] = round((end - start).total_seconds(), 1)

    log.info("\n" + "=" * 60)
    log.info("Pipeline complete")
    log.info(f"Duration: {report['duration_seconds']}s")
    log.info(json.dumps(report["totals"], indent=2))

    # Save report JSON
    os.makedirs(os.path.join(os.path.dirname(__file__), "reports"), exist_ok=True)
    fname = os.path.join(
        os.path.dirname(__file__), "reports",
        f"run_{start.strftime('%Y%m%d_%H%M%S')}.json"
    )
    with open(fname, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, default=str)
    log.info(f"Report saved → {fname}")
    log.info("=" * 60)

    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="EngineerPrep India Job Aggregator")
    parser.add_argument(
        "--dry-run", action="store_true",
        help="Fetch and filter jobs but do NOT write to the database."
    )
    parser.add_argument(
        "--source", default=None,
        help="Run only this source (e.g. --source=remotive)."
    )
    args = parser.parse_args()
    run_pipeline(dry_run=args.dry_run, only_source=args.source)
