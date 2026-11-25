"""Job URL validation."""
from __future__ import annotations

import requests
from config import REQUEST_TIMEOUT, USER_AGENT
from logger import get_logger

log = get_logger("validator")


def validate_url(url: str) -> bool:
    """HEAD request to check URL is reachable. Returns True if status < 400."""
    if not url or not url.startswith("http"):
        return False
    try:
        resp = requests.head(
            url,
            timeout=REQUEST_TIMEOUT,
            allow_redirects=True,
            headers={"User-Agent": USER_AGENT},
        )
        return resp.status_code < 400
    except Exception as e:
        log.debug(f"URL check failed for {url}: {e}")
        return False


def validate_job(job: dict) -> tuple:
    """
    Quick structural validation.
    Returns (valid: bool, verification_status: str)
    """
    if not (job.get("title") or "").strip():
        return False, "REJECTED"
    if not (job.get("company") or "").strip():
        return False, "REJECTED"
    url = job.get("application_url", "")
    if not url or not url.startswith("http"):
        return False, "REJECTED"
    return True, "PENDING_VALIDATION"
