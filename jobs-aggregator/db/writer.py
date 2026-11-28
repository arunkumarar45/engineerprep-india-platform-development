"""Database read/write for aggregated job listings."""
from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
import psycopg2
from logger import get_logger
from db.connection import get_connection

log = get_logger("db.writer")

_SCHEMA_SQL = """
ALTER TABLE opportunities
  ADD COLUMN IF NOT EXISTS source VARCHAR(60) NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN IF NOT EXISTS source_job_id VARCHAR(300),
  ADD COLUMN IF NOT EXISTS source_url TEXT,
  ADD COLUMN IF NOT EXISTS experience_category VARCHAR(60) DEFAULT 'UNSPECIFIED',
  ADD COLUMN IF NOT EXISTS experience_text VARCHAR(300),
  ADD COLUMN IF NOT EXISTS short_description TEXT,
  ADD COLUMN IF NOT EXISTS verification_status VARCHAR(60) NOT NULL DEFAULT 'PENDING_VALIDATION',
  ADD COLUMN IF NOT EXISTS discovered_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS logo_url TEXT,
  ADD COLUMN IF NOT EXISTS is_aggregated BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS job_category VARCHAR(80),
  ADD COLUMN IF NOT EXISTS tags JSONB DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS dedup_hash VARCHAR(64);

CREATE INDEX IF NOT EXISTS opportunities_source_idx ON opportunities(source);
CREATE INDEX IF NOT EXISTS opportunities_is_aggregated_idx ON opportunities(is_aggregated);
CREATE INDEX IF NOT EXISTS opportunities_verification_status_idx ON opportunities(verification_status);
CREATE INDEX IF NOT EXISTS opportunities_dedup_hash_idx ON opportunities(dedup_hash);
CREATE INDEX IF NOT EXISTS opportunities_experience_category_idx ON opportunities(experience_category);
"""


def _get_or_create_company(
    cur,
    company_name: str | None,
    website: str | None = None,
    logo_url: str | None = None,
    company_cache: dict[str, str] | None = None,
) -> str | None:
    """Ensure company exists in companies table, return its UUID string."""
    name = (company_name or "").strip() or "Tech Partner"
    cache_key = name.lower()

    if company_cache is not None and cache_key in company_cache:
        return company_cache[cache_key]

    cur.execute("SELECT id FROM companies WHERE LOWER(name) = LOWER(%s) LIMIT 1", (name,))
    row = cur.fetchone()
    if row:
        cid = str(row[0])
        if company_cache is not None:
            company_cache[cache_key] = cid
        return cid

    # Generate initials for logoText (e.g. Amazon -> AM, Google Cloud -> GC)
    clean_name = re.sub(r'[^a-zA-Z0-9\s]', '', name).strip()
    words = clean_name.split()
    if len(words) >= 2:
        logo_text = (words[0][0] + words[1][0]).upper()
    elif len(clean_name) >= 2:
        logo_text = clean_name[:2].upper()
    else:
        logo_text = (clean_name or "CO")[:2].upper()

    colors = [
        "#FF5A00", "#1D4ED8", "#0F766E", "#6D28D9", "#B45309",
        "#0369A1", "#059669", "#DC2626", "#4F46E5", "#17212B"
    ]
    color_idx = int(hashlib.md5(name.encode("utf-8")).hexdigest(), 16) % len(colors)
    color = colors[color_idx]

    site = website
    if not site:
        clean_slug = re.sub(r'[^a-z0-9]', '', name.lower())
        site = f"https://www.{clean_slug}.com" if clean_slug else "https://engineerprep-india.vercel.app"

    about = f"Verified career opportunities and entry-level positions at {name}."

    cur.execute("""
        INSERT INTO companies (name, logo_text, logo_color, website, about)
        VALUES (%s, %s, %s, %s, %s)
        RETURNING id
    """, (name, logo_text[:8], color, site, about))
    row = cur.fetchone()
    if row:
        cid = str(row[0])
        if company_cache is not None:
            company_cache[cache_key] = cid
        return cid
    return None


class JobWriterSession:
    """Persistent DB connection & in-memory company cache for one pipeline run."""

    def __init__(self) -> None:
        self.conn = None
        self.company_cache: dict[str, str] = {}

    def __enter__(self) -> "JobWriterSession":
        self.conn = get_connection()
        self._warm_company_cache()
        return self

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        if self.conn is not None:
            try:
                self.conn.close()
            except Exception:
                pass
            self.conn = None

    def _ensure_conn(self):
        if self.conn is None or self.conn.closed:
            self.conn = get_connection()
        return self.conn

    def _warm_company_cache(self) -> None:
        try:
            with self.conn.cursor() as cur:
                cur.execute("SELECT id, name FROM companies")
                for cid, name in cur.fetchall():
                    if name:
                        self.company_cache[name.strip().lower()] = str(cid)
            log.info(f"Preloaded {len(self.company_cache)} companies into cache")
        except Exception as e:
            log.warning(f"Could not preload company cache: {e}")

    def upsert_job(self, job: dict, auto_open: bool = True) -> bool:
        try:
            return upsert_job(
                job,
                auto_open=auto_open,
                conn=self._ensure_conn(),
                company_cache=self.company_cache,
            )
        except (psycopg2.OperationalError, psycopg2.InterfaceError) as e:
            log.warning(f"DB connection dropped ({e}); reconnecting once...")
            self.conn = get_connection()
            return upsert_job(
                job,
                auto_open=auto_open,
                conn=self.conn,
                company_cache=self.company_cache,
            )


def ensure_schema(conn=None) -> None:
    """Idempotently verify required aggregator columns, indexes, and automation rule exist."""
    own_conn = conn is None
    conn = conn or get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(_SCHEMA_SQL)
            cur.execute("""
                INSERT INTO automation_rules (
                    key, name, description, category, cron_expression, queue_name, status
                ) VALUES (
                    'daily-jobs-aggregator',
                    'Daily Jobs & Internships Aggregator',
                    'Automatically discovers, filters, deduplicates, and publishes fresher jobs & internships daily from 8 public sources via GitHub Actions.',
                    'Jobs',
                    '30 20 * * *',
                    'job-alert-queue',
                    'ACTIVE'
                )
                ON CONFLICT (key) DO NOTHING
            """)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        if own_conn:
            conn.close()


def sanitize_source_urls(conn=None) -> int:
    """Self-heal any rows whose source_url is plain text instead of an HTTP URL."""
    own_conn = conn is None
    conn = conn or get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE opportunities
                SET source_url = application_url
                WHERE source_url IS NOT NULL
                  AND source_url NOT LIKE 'http%'
                  AND application_url LIKE 'http%'
            """)
            count = cur.rowcount
        conn.commit()
        if count:
            log.info(f"Sanitized {count} non-URL source_url rows")
        return count
    except Exception as e:
        conn.rollback()
        log.warning(f"source_url sanitization skipped: {e}")
        return 0
    finally:
        if own_conn:
            conn.close()


def load_existing_hashes(conn=None) -> set:
    """Load all dedup_hash values for aggregated jobs."""
    own_conn = conn is None
    conn = conn or get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT dedup_hash FROM opportunities "
                "WHERE is_aggregated = true AND dedup_hash IS NOT NULL"
            )
            return {row[0] for row in cur.fetchall()}
    finally:
        if own_conn:
            conn.close()


def upsert_job(
    job: dict,
    auto_open: bool = True,
    conn=None,
    company_cache: dict[str, str] | None = None,
) -> bool:
    """
    Insert a new aggregated job.
    Links company to `companies` table and attaches `company_id`.
    By default, sets status='OPEN' and verification_status='VERIFIED' for public visibility.
    """
    own_conn = conn is None
    conn = conn or get_connection()
    try:
        with conn.cursor() as cur:
            company_id = _get_or_create_company(
                cur,
                job.get("company"),
                job.get("company_website"),
                job.get("logo_url"),
                company_cache=company_cache,
            )

            logo_url = job.get("logo_url")
            if not logo_url and job.get("company"):
                clean_slug = re.sub(r'[^a-z0-9]', '', job["company"].lower())
                if clean_slug:
                    logo_url = f"https://www.google.com/s2/favicons?domain={clean_slug}.com&sz=128"

            status = "OPEN" if auto_open else "PENDING"
            verification_status = "VERIFIED" if auto_open else "PENDING_VALIDATION"

            cur.execute("""
                INSERT INTO opportunities (
                    company_id,
                    title, description, short_description,
                    opportunity_type, location, work_mode,
                    required_skills,
                    salary_min, salary_max, stipend, duration,
                    application_deadline, application_url,
                    status,
                    posted_at,
                    source, source_job_id, source_url,
                    experience_category, experience_text,
                    verification_status,
                    discovered_at,
                    logo_url,
                    is_aggregated,
                    job_category,
                    tags,
                    dedup_hash
                ) VALUES (
                    %(company_id)s,
                    %(title)s, %(description)s, %(short_description)s,
                    %(opportunity_type)s, %(location)s, %(work_mode)s,
                    %(required_skills)s::jsonb,
                    %(salary_min)s, %(salary_max)s, %(stipend)s, %(duration)s,
                    %(application_deadline)s, %(application_url)s,
                    %(status)s,
                    %(posted_at)s,
                    %(source)s, %(source_job_id)s, %(source_url)s,
                    %(experience_category)s, %(experience_text)s,
                    %(verification_status)s,
                    NOW(),
                    %(logo_url)s,
                    true,
                    %(job_category)s,
                    %(tags)s::jsonb,
                    %(dedup_hash)s
                )
                ON CONFLICT DO NOTHING
            """, {
                **job,
                "company_id":          company_id,
                "logo_url":            logo_url,
                "status":              status,
                "verification_status": verification_status,
                "required_skills":     json.dumps(job.get("required_skills") or []),
                "tags":                json.dumps(job.get("tags") or []),
            })
            inserted = cur.rowcount > 0
            conn.commit()
            return inserted
    except (psycopg2.OperationalError, psycopg2.InterfaceError):
        if not own_conn:
            raise
        try:
            conn.rollback()
        except Exception:
            pass
        return False
    except Exception as e:
        conn.rollback()
        log.error(f"DB insert error for '{job.get('title')}': {e}")
        return False
    finally:
        if own_conn:
            conn.close()


def expire_old_jobs(max_age_days: int = 60, conn=None) -> int:
    """Mark old or past-deadline aggregated jobs as CLOSED so /jobs stays fresh."""
    own_conn = conn is None
    conn = conn or get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE opportunities
                SET status = 'CLOSED',
                    verification_status = 'EXPIRED'
                WHERE is_aggregated = true
                  AND status IN ('OPEN', 'PENDING')
                  AND (
                    posted_at < NOW() - INTERVAL '1 day' * %s
                    OR (application_deadline IS NOT NULL AND application_deadline < NOW())
                  )
            """, (max_age_days,))
            count = cur.rowcount
        conn.commit()
        if count:
            log.info(f"Expired {count} old/past-deadline aggregated jobs")
        return count
    except Exception as e:
        conn.rollback()
        log.error(f"Expiry error: {e}")
        return 0
    finally:
        if own_conn:
            conn.close()


def get_aggregated_counts(conn=None) -> dict:
    """Return summary counts of aggregated jobs in DB."""
    own_conn = conn is None
    conn = conn or get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    COUNT(*)                                               AS total,
                    COUNT(*) FILTER (WHERE status='PENDING')               AS pending,
                    COUNT(*) FILTER (WHERE status='OPEN')                  AS open,
                    COUNT(*) FILTER (WHERE status='CLOSED')                AS closed,
                    COUNT(*) FILTER (WHERE verification_status='VERIFIED') AS verified,
                    COUNT(*) FILTER (WHERE verification_status='REJECTED') AS rejected,
                    COUNT(*) FILTER (WHERE opportunity_type='INTERNSHIP')  AS internships,
                    COUNT(*) FILTER (WHERE source='INTERNSHALA' AND status='OPEN') AS internshala,
                    COUNT(*) FILTER (WHERE source='LINKEDIN' AND status='OPEN')    AS linkedin,
                    COUNT(*) FILTER (WHERE source='REMOTIVE' AND status='OPEN')    AS remotive,
                    COUNT(*) FILTER (WHERE source='ARBEITNOW' AND status='OPEN')   AS arbeitnow,
                    COUNT(*) FILTER (WHERE source='REMOTEOK' AND status='OPEN')    AS remoteok,
                    COUNT(*) FILTER (WHERE source='JOBICY' AND status='OPEN')      AS jobicy,
                    COUNT(*) FILTER (WHERE source='GREENHOUSE' AND status='OPEN')  AS greenhouse,
                    COUNT(*) FILTER (WHERE source='LEVER' AND status='OPEN')       AS lever
                FROM opportunities
                WHERE is_aggregated = true
            """)
            row = cur.fetchone()
            cols = [d[0] for d in cur.description]
            return dict(zip(cols, row)) if row else {}
    finally:
        if own_conn:
            conn.close()


def record_automation_execution(
    totals: dict,
    duration_seconds: float,
    trigger_source: str = "SCHEDULE",
    status: str = "SUCCESS",
    message: str | None = None,
    started_at: datetime | None = None,
    conn=None,
) -> None:
    """Record run telemetry into automation_rules and automation_executions for /admin/automations."""
    own_conn = conn is None
    conn = conn or get_connection()
    finished = datetime.now(timezone.utc)
    started = started_at or finished
    # Next scheduled UTC run: 20:30 UTC (2:00 AM IST next day)
    next_run = finished.replace(hour=20, minute=30, second=0, microsecond=0)
    if next_run <= finished:
        next_run += timedelta(days=1)

    try:
        with conn.cursor() as cur:
            cur.execute("SELECT id FROM automation_rules WHERE key = 'daily-jobs-aggregator' LIMIT 1")
            row = cur.fetchone()
            rule_id = row[0] if row else None
            if rule_id:
                cur.execute(
                    """
                    UPDATE automation_rules
                    SET last_executed_at = %s,
                        next_execution_at = %s,
                        updated_at = NOW()
                    WHERE id = %s
                    """,
                    (finished, next_run, rule_id),
                )
                cur.execute(
                    """
                    INSERT INTO automation_executions (
                        rule_id, status, trigger_source, attempts,
                        message, result, started_at, finished_at
                    ) VALUES (%s, %s, %s, 1, %s, %s::jsonb, %s, %s)
                    """,
                    (
                        rule_id,
                        status,
                        trigger_source[:40],
                        message or f"Inserted {totals.get('inserted', 0)} new jobs, expired {totals.get('expired', 0)}.",
                        json.dumps({**totals, "duration_seconds": duration_seconds}),
                        started,
                        finished,
                    ),
                )
        conn.commit()
    except Exception as e:
        conn.rollback()
        log.warning(f"Could not record automation execution: {e}")
    finally:
        if own_conn:
            conn.close()
