"""Duplicate detection using content hashing."""
from __future__ import annotations

import hashlib
import re


def _clean(s: str) -> str:
    s = s.lower().strip()
    s = re.sub(r'[^a-z0-9]', '', s)
    return s


def make_dedup_hash(company: str, title: str, location: str) -> str:
    """SHA-256 hash of normalized company + title + location."""
    key = _clean(company) + "|" + _clean(title) + "|" + _clean(location)
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def is_duplicate(dedup_hash: str, existing_hashes: set) -> bool:
    return bool(dedup_hash) and dedup_hash in existing_hashes
