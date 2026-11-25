"""
Company logo fetcher with local disk cache.
Priority: (1) source-provided logo URL  (2) Google favicon service (free, no key)
"""
from __future__ import annotations

import hashlib
import os
import requests
from config import LOGO_CACHE_DIR, REQUEST_TIMEOUT, USER_AGENT
from logger import get_logger

log = get_logger("logos")
os.makedirs(LOGO_CACHE_DIR, exist_ok=True)


def get_logo_url(company_website: str | None, source_logo: str | None = None) -> str | None:
    """
    Return the best available logo URL for a company.
    Uses Google's public favicon service — no API key required.
    """
    if source_logo and source_logo.startswith("http"):
        return source_logo

    if company_website:
        # Google S2 favicon service (publicly accessible, free)
        domain = company_website.rstrip("/").replace("https://", "").replace("http://", "").split("/")[0]
        return f"https://www.google.com/s2/favicons?domain={domain}&sz=64"

    return None


def prefetch_logo(url: str) -> bool:
    """
    Optionally pre-cache a logo locally.
    Returns True if cached successfully.
    """
    if not url:
        return False
    try:
        fname = hashlib.md5(url.encode()).hexdigest() + ".png"
        fpath = os.path.join(LOGO_CACHE_DIR, fname)
        if os.path.exists(fpath) and os.path.getsize(fpath) > 100:
            return True  # already cached
        resp = requests.get(url, timeout=10, headers={"User-Agent": USER_AGENT})
        if resp.status_code == 200 and len(resp.content) > 100:
            with open(fpath, "wb") as f:
                f.write(resp.content)
            return True
    except Exception as e:
        log.debug(f"Logo prefetch failed for {url}: {e}")
    return False
