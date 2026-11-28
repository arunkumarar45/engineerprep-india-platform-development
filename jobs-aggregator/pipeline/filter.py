"""Job filtering engine — experience, age, location relevance."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import Tuple

from config import (
    REJECT_EXPERIENCE_PATTERNS,
    FRESHER_PATTERNS,
    MAX_JOB_AGE_DAYS,
    INDIAN_LOCATION_KEYWORDS,
    NON_ENGLISH_REJECT_PATTERNS,
    NON_INDIA_COMPANY_PATTERNS,
)


def _is_fresher_eligible(job: dict) -> Tuple[bool, str]:
    """
    Returns (eligible, experience_category).
    experience_category: FRESHER | 0_1_YRS | 0_2_YRS | 1_3_YRS |
                         ENTRY_LEVEL | INTERNSHIP | UNSPECIFIED | REJECTED_SENIOR
    """
    text = f"{job.get('title', '')} {job.get('description', '')}".lower()

    # Hard reject: senior/experienced patterns
    for pat in REJECT_EXPERIENCE_PATTERNS:
        if re.search(pat, text, re.IGNORECASE):
            return False, "REJECTED_SENIOR"

    # Internship takes priority
    if re.search(r'\b(intern|internship)\b', text, re.IGNORECASE):
        return True, "INTERNSHIP"

    # Fresher positive signals → classify
    for pat in FRESHER_PATTERNS:
        if re.search(pat, text, re.IGNORECASE):
            if re.search(r'\b0\s*[-–]\s*1\s*years?\b', text):
                return True, "0_1_YRS"
            if re.search(r'\b0\s*[-–]\s*2\s*years?\b', text):
                return True, "0_2_YRS"
            if re.search(r'\b[12]\s*[-–]\s*3\s*years?\b', text):
                return True, "1_3_YRS"
            if re.search(r'\b(fresher|fresh\s+graduate|no\s+experience)\b', text, re.IGNORECASE):
                return True, "FRESHER"
            if re.search(r'\b(trainee|apprentice|associate\s+engineer)\b', text, re.IGNORECASE):
                return True, "ENTRY_LEVEL"
            return True, "ENTRY_LEVEL"

    # No positive signals → pass through as UNSPECIFIED (may still be useful)
    return True, "UNSPECIFIED"


def _is_too_old(job: dict) -> bool:
    posted = job.get("posted_at")
    if not posted:
        return False  # No date info → don't reject
    if isinstance(posted, str):
        try:
            posted = datetime.fromisoformat(posted.replace("Z", "+00:00"))
        except Exception:
            return False
    if posted.tzinfo is None:
        posted = posted.replace(tzinfo=timezone.utc)
    age_days = (datetime.now(timezone.utc) - posted).days
    return age_days > MAX_JOB_AGE_DAYS


def _is_english_job(job: dict) -> bool:
    """Reject jobs clearly in non-English languages (French, German, Spanish, etc.)."""
    text = f"{job.get('title', '')} {job.get('description', '') or ''}"
    for pat in NON_ENGLISH_REJECT_PATTERNS:
        if re.search(pat, text, re.IGNORECASE):
            return False
    return True


def _is_non_india_company(job: dict) -> bool:
    """Reject clearly non-India-focused companies (e.g. language-specific recruiters)."""
    company = (job.get("company") or "").lower()
    for pat in NON_INDIA_COMPANY_PATTERNS:
        if re.search(pat, company, re.IGNORECASE):
            return True
    return False


def _is_india_relevant(job: dict) -> bool:
    src = (job.get("source") or "").upper()
    if src in ("INTERNSHALA",):
        return True
    loc = (job.get("location") or "").lower()
    work_mode = (job.get("work_mode") or "").upper()
    if work_mode == "REMOTE":
        # Remote jobs pass location check but still filter non-English / non-India-focused
        return True
    return any(kw in loc for kw in INDIAN_LOCATION_KEYWORDS)


def filter_job(job: dict) -> Tuple[bool, str, str]:
    """
    Returns (should_keep, reason, experience_category).
    reason: 'ok' | 'missing_title' | 'missing_company' | 'missing_url' |
            'too_old' | 'senior_role' | 'not_india_relevant'
    """
    # Required fields
    if not (job.get("title") or "").strip():
        return False, "missing_title", "UNSPECIFIED"
    if not (job.get("company") or "").strip():
        return False, "missing_company", "UNSPECIFIED"
    if not (job.get("application_url") or "").strip():
        return False, "missing_url", "UNSPECIFIED"

    # Age check
    if _is_too_old(job):
        return False, "too_old", "UNSPECIFIED"

    # India relevance check
    if not _is_india_relevant(job):
        return False, "not_india_relevant", "UNSPECIFIED"

    # Language check — reject non-English job postings (French, German, Spanish, etc.)
    if not _is_english_job(job):
        return False, "non_english", "UNSPECIFIED"

    # Company check — reject clearly non-India-focused companies
    if _is_non_india_company(job):
        return False, "non_india_company", "UNSPECIFIED"

    # Experience check
    eligible, exp_cat = _is_fresher_eligible(job)
    if not eligible:
        return False, "senior_role", exp_cat

    return True, "ok", exp_cat
