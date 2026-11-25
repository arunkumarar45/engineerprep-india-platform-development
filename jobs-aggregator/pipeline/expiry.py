"""Job freshness and expiry checking."""
from __future__ import annotations

from datetime import datetime, timezone
from config import STALE_AFTER_DAYS, EXPIRY_DAYS


def get_job_freshness(posted_at) -> str:
    """Returns 'FRESH' | 'STALE' | 'EXPIRED'."""
    if not posted_at:
        return "FRESH"  # unknown age → assume fresh
    if isinstance(posted_at, str):
        try:
            posted_at = datetime.fromisoformat(posted_at.replace("Z", "+00:00"))
        except Exception:
            return "FRESH"
    if posted_at.tzinfo is None:
        posted_at = posted_at.replace(tzinfo=timezone.utc)
    age_days = (datetime.now(timezone.utc) - posted_at).days
    if age_days > EXPIRY_DAYS:
        return "EXPIRED"
    if age_days > STALE_AFTER_DAYS:
        return "STALE"
    return "FRESH"
