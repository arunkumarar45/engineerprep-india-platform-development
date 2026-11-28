"""Normalize a RawJob into a flat dict ready for DB insert."""
from __future__ import annotations

import re
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sources import RawJob

from config import LOCATION_ALIASES


def _strip_html(text: str) -> str:
    """Remove HTML tags and clean whitespace."""
    if not text:
        return ""
    text = re.sub(r'<[^>]+>', ' ', text)
    text = re.sub(r'&nbsp;', ' ', text)
    text = re.sub(r'&amp;', '&', text)
    text = re.sub(r'&lt;', '<', text)
    text = re.sub(r'&gt;', '>', text)
    text = re.sub(r'\s+', ' ', text).strip()
    return text


def _normalize_location(raw: str) -> str:
    if not raw:
        return "India"
    lower = raw.lower().strip()
    for alias, canonical in LOCATION_ALIASES.items():
        if alias in lower:
            return canonical
    # Title-case the original if no alias matches
    return raw.strip().title() or "India"


def _make_short_description(desc: str, max_chars: int = 300) -> str:
    if not desc:
        return ""
    clean = _strip_html(desc)
    if len(clean) <= max_chars:
        return clean
    # Truncate at last full sentence boundary
    truncated = clean[:max_chars]
    last_period = truncated.rfind(".")
    if last_period > 100:
        return truncated[: last_period + 1]
    return truncated.rstrip() + "…"


def normalize_job(raw_job: "RawJob") -> dict:
    """Convert RawJob → normalized dict for pipeline + DB."""
    title = (raw_job.title or "").strip()
    company = (raw_job.company or "").strip()
    location = _normalize_location(raw_job.location or "")
    description = _strip_html(raw_job.description or "")[:10_000]
    short_description = _make_short_description(raw_job.description or "")
    app_url = (raw_job.application_url or "").strip()
    source_url = (raw_job.source_url or app_url).strip()
    if not source_url.startswith(("http://", "https://")):
        source_url = app_url if app_url.startswith(("http://", "https://")) else ""

    # Work mode
    wm_map = {"ONSITE": "ONSITE", "REMOTE": "REMOTE", "HYBRID": "HYBRID"}
    work_mode = wm_map.get(raw_job.work_mode.upper(), "ONSITE")
    if "remote" in location.lower():
        work_mode = "REMOTE"
    elif "hybrid" in location.lower():
        work_mode = "HYBRID"

    # Opportunity type
    opp_type = "JOB"
    if raw_job.job_type == "INTERNSHIP" or "intern" in title.lower():
        opp_type = "INTERNSHIP"

    # Skills — deduplicate, limit
    skills = list(dict.fromkeys(
        s.strip() for s in (raw_job.required_skills or []) if isinstance(s, str) and s.strip()
    ))[:15]

    return {
        "title": title,
        "company": company,
        "location": location,
        "description": description,
        "short_description": short_description,
        "application_url": app_url,
        "source": raw_job.source,
        "source_job_id": raw_job.source_job_id,
        "source_url": source_url,
        "opportunity_type": opp_type,
        "work_mode": work_mode,
        "required_skills": skills,
        "salary_min": raw_job.salary_min,
        "salary_max": raw_job.salary_max,
        "stipend": raw_job.stipend,
        "duration": None,
        "application_deadline": raw_job.application_deadline,
        "posted_at": raw_job.posted_at,
        "logo_url": raw_job.logo_url,
        "company_website": raw_job.company_website,
        "experience_text": raw_job.experience_text,
    }
