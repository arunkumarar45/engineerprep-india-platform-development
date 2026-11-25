"""Database read/write for aggregated job listings."""
from __future__ import annotations

import hashlib
import json
import re
from logger import get_logger
from db.connection import get_connection

log = get_logger("db.writer")


def _get_or_create_company(cur, company_name: str | None, website: str | None = None, logo_url: str | None = None) -> str | None:
    """Ensure company exists in companies table, return its UUID string."""
    name = (company_name or "").strip()
    if not name:
        name = "Tech Partner"

    cur.execute("SELECT id FROM companies WHERE LOWER(name) = LOWER(%s) LIMIT 1", (name,))
    row = cur.fetchone()
    if row:
        return str(row[0])

    # Generate initials for logoText (e.g. Amazon -> AM, Google Cloud -> GC)
    clean_name = re.sub(r'[^a-zA-Z0-9\s]', '', name).strip()
    words = clean_name.split()
    if len(words) >= 2:
        logo_text = (words[0][0] + words[1][0]).upper()
    elif len(clean_name) >= 2:
        logo_text = clean_name[:2].upper()
    else:
        logo_text = (clean_name or "CO")[:2].upper()

    # Dynamic modern brand color palette based on name hash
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
    return str(row[0]) if row else None


def load_existing_hashes() -> set:
    """Load all dedup_hash values for aggregated jobs."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "SELECT dedup_hash FROM opportunities "
                "WHERE is_aggregated = true AND dedup_hash IS NOT NULL"
            )
            return {row[0] for row in cur.fetchall()}
    finally:
        conn.close()


def upsert_job(job: dict, auto_open: bool = True) -> bool:
    """
    Insert a new aggregated job.
    Links company to `companies` table and attaches `company_id`.
    By default, sets status='OPEN' and verification_status='VERIFIED' for local visibility.
    """
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            # Resolve or create company
            company_id = _get_or_create_company(
                cur,
                job.get("company"),
                job.get("company_website"),
                job.get("logo_url")
            )

            # Resolve logo URL (custom, or Google S2 favicon service)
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
    except Exception as e:
        conn.rollback()
        log.error(f"DB insert error for '{job.get('title')}': {e}")
        return False
    finally:
        conn.close()


def expire_old_jobs(max_age_days: int = 60) -> int:
    """Mark old PENDING aggregated jobs as CLOSED."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE opportunities
                SET status = 'CLOSED',
                    verification_status = 'EXPIRED'
                WHERE is_aggregated = true
                  AND status = 'PENDING'
                  AND posted_at < NOW() - INTERVAL '1 day' * %s
            """, (max_age_days,))
            count = cur.rowcount
            conn.commit()
            if count:
                log.info(f"Expired {count} old aggregated jobs")
            return count
    except Exception as e:
        conn.rollback()
        log.error(f"Expiry error: {e}")
        return 0
    finally:
        conn.close()


def get_aggregated_counts() -> dict:
    """Return summary counts of aggregated jobs in DB."""
    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT
                    COUNT(*)                                          AS total,
                    COUNT(*) FILTER (WHERE status='PENDING')         AS pending,
                    COUNT(*) FILTER (WHERE status='OPEN')            AS open,
                    COUNT(*) FILTER (WHERE verification_status='VERIFIED')  AS verified,
                    COUNT(*) FILTER (WHERE verification_status='REJECTED')  AS rejected,
                    COUNT(*) FILTER (WHERE opportunity_type='INTERNSHIP')   AS internships,
                    COUNT(*) FILTER (WHERE source='REMOTIVE')               AS remotive,
                    COUNT(*) FILTER (WHERE source='ARBEITNOW')              AS arbeitnow,
                    COUNT(*) FILTER (WHERE source='REMOTEOK')               AS remoteok,
                    COUNT(*) FILTER (WHERE source='JOBICY')                 AS jobicy,
                    COUNT(*) FILTER (WHERE source='GREENHOUSE')             AS greenhouse,
                    COUNT(*) FILTER (WHERE source='LEVER')                  AS lever
                FROM opportunities
                WHERE is_aggregated = true
            """)
            row = cur.fetchone()
            cols = [d[0] for d in cur.description]
            return dict(zip(cols, row)) if row else {}
    finally:
        conn.close()
