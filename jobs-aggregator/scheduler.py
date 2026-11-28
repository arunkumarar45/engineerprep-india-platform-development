#!/usr/bin/env python3
"""
EngineerPrep India — Automated Job Aggregation Pipeline
========================================================
Run modes:
  python scheduler.py                   # Full live run (inserts to configured DATABASE_URL)
  python scheduler.py --dry-run         # Fetch + filter + report, no DB writes
  python scheduler.py --source=remotive # Run only one source
  python scheduler.py --dry-run --source=arbeitnow

The pipeline:
  1. Ensure aggregator schema & automation rule exist
  2. Sanitize any legacy non-URL source_url rows
  3. Fetch raw jobs from each enabled source
  4. Normalize to flat dict
  5. Filter (experience, age, language, India-relevance)
  6. Classify category + extract tags
  7. Deduplicate (hash-based)
  8. Validate (structural check)
  9. Upsert to DB with status=OPEN, verification_status=VERIFIED
  10. Expire stale or past-deadline aggregated jobs
  11. Record execution audit log in automation_executions + save JSON report
"""
from __future__ import annotations

import sys
import os
import json
import argparse
from contextlib import nullcontext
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
    JobWriterSession,
    ensure_schema,
    sanitize_source_urls,
    load_existing_hashes,
    expire_old_jobs,
    get_aggregated_counts,
    record_automation_execution,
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


def _detect_trigger(cli_trigger: str | None) -> str:
    if cli_trigger:
        return cli_trigger.upper()
    gh_event = (os.getenv("GITHUB_EVENT_NAME") or "").lower()
    if gh_event == "schedule":
        return "SCHEDULE"
    if gh_event == "workflow_dispatch":
        return "MANUAL"
    if os.getenv("GITHUB_ACTIONS") == "true":
        return "GITHUB_ACTIONS"
    return "CLI"


def run_pipeline(
    dry_run: bool = False,
    only_source: str | None = None,
    trigger_source: str | None = None,
) -> dict:
    start = datetime.now(timezone.utc)
    trigger = _detect_trigger(trigger_source)
    log.info("=" * 60)
    log.info("EngineerPrep India — Job Aggregator Pipeline")
    log.info(f"Mode: {'DRY RUN (no DB writes)' if dry_run else 'LIVE'} | Trigger: {trigger}")
    log.info(f"Started: {start.isoformat()}")
    log.info("=" * 60)

    report: dict = {
        "run_at": start.isoformat(),
        "dry_run": dry_run,
        "trigger_source": trigger,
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
            "sanitized_urls": 0,
        },
        "fatal_error": None,
    }

    existing_hashes: set = set()
    session_hashes: set = set()
    sources_attempted = 0
    sources_failed = 0

    ctx = nullcontext(None) if dry_run else JobWriterSession()

    try:
        with ctx as session:
            if not dry_run and session is not None:
                ensure_schema(conn=session.conn)
                report["totals"]["sanitized_urls"] = sanitize_source_urls(conn=session.conn)
                existing_hashes = load_existing_hashes(conn=session.conn)
                log.info(f"Loaded {len(existing_hashes)} existing dedup hashes from DB")

            for source in ALL_SOURCES:
                src_name = source.source_name

                if only_source and src_name.lower() != only_source.lower():
                    continue

                if not source.is_enabled():
                    log.info(f"[{src_name}] Disabled in config — skipping")
                    continue

                sources_attempted += 1
                src_report: dict = {
                    "fetched": 0, "inserted": 0, "rejected": 0,
                    "skip_existing": 0, "errors": [],
                }

                # ── Fetch ───────────────────────────────────────────────────
                try:
                    log.info(f"\n[{src_name}] Fetching...")
                    raw_jobs = source.fetch()
                    src_report["fetched"] = len(raw_jobs)
                    report["totals"]["fetched"] += len(raw_jobs)
                    log.info(f"[{src_name}] Fetched {len(raw_jobs)} raw jobs")
                except Exception as e:
                    sources_failed += 1
                    log.error(f"[{src_name}] Source fetch FAILED: {e}")
                    src_report["errors"].append(str(e))
                    report["sources"][src_name] = src_report
                    continue

                # ── Process each job ────────────────────────────────────────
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
                        valid, _v_status = validate_job(job)
                        if not valid:
                            src_report["rejected"] += 1
                            report["totals"]["rejected_missing_fields"] += 1
                            continue

                        # 6. Freshness check
                        freshness = get_job_freshness(job.get("posted_at"))
                        if freshness == "EXPIRED":
                            src_report["rejected"] += 1
                            report["totals"]["rejected_too_old"] += 1
                            continue

                        # 7. Insert (or dry-run log)
                        if dry_run or session is None:
                            log.info(
                                f"  [DRY] {job['company']} — {job['title']} "
                                f"| {job['location']} | {exp_cat} | {job['job_category']}"
                            )
                            src_report["inserted"] += 1
                            report["totals"]["inserted"] += 1
                        else:
                            inserted = session.upsert_job(job)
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

            # ── Expire old / past-deadline jobs ─────────────────────────────
            if not dry_run and session is not None:
                try:
                    expired = expire_old_jobs(EXPIRY_DAYS, conn=session._ensure_conn())
                    report["totals"]["expired"] = expired
                except Exception as e:
                    log.error(f"Expiry step failed: {e}")

                try:
                    report["db_counts"] = get_aggregated_counts(conn=session._ensure_conn())
                except Exception as e:
                    log.warning(f"Could not load DB counts: {e}")
                    report["db_counts"] = {}
            else:
                report["db_counts"] = {}

            end = datetime.now(timezone.utc)
            report["duration_seconds"] = round((end - start).total_seconds(), 1)

            if not dry_run and session is not None:
                exec_status = "FAILED" if (sources_attempted > 0 and sources_failed == sources_attempted) else "SUCCESS"
                record_automation_execution(
                    totals=report["totals"],
                    duration_seconds=report["duration_seconds"],
                    trigger_source=trigger,
                    status=exec_status,
                    started_at=start,
                    conn=session._ensure_conn(),
                )
    except Exception as e:
        end = datetime.now(timezone.utc)
        report["duration_seconds"] = round((end - start).total_seconds(), 1)
        report["fatal_error"] = str(e)
        log.error(f"Pipeline fatal DB/runtime error: {e}")

    # ── Finish & save report ────────────────────────────────────────────────
    log.info("\n" + "=" * 60)
    log.info("Pipeline complete")
    log.info(f"Duration: {report['duration_seconds']}s")
    log.info(json.dumps(report["totals"], indent=2))

    os.makedirs(os.path.join(os.path.dirname(__file__), "reports"), exist_ok=True)
    fname = os.path.join(
        os.path.dirname(__file__), "reports",
        f"run_{start.strftime('%Y%m%d_%H%M%S')}.json"
    )
    with open(fname, "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2, default=str)
    log.info(f"Report saved -> {fname}")
    log.info("=" * 60)

    if report["fatal_error"] or (sources_attempted > 0 and sources_failed == sources_attempted):
        report["_failed"] = True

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
    parser.add_argument(
        "--trigger", default=None,
        help="Trigger source label recorded in automation_executions (SCHEDULE, MANUAL, CLI)."
    )
    args = parser.parse_args()
    result = run_pipeline(dry_run=args.dry_run, only_source=args.source, trigger_source=args.trigger)
    if result.get("_failed"):
        sys.exit(1)
