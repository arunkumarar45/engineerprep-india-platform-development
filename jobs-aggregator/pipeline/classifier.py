"""Role category classifier and tag extractor."""
from __future__ import annotations

import re
from config import ROLE_CATEGORIES


def classify_category(job: dict) -> str:
    """Classify job into a role category string."""
    text = f"{job.get('title', '')} {job.get('description', '')}".lower()

    # Internship takes priority
    if re.search(r'\b(intern|internship)\b', text):
        return "INTERNSHIP"

    for category, keywords in ROLE_CATEGORIES.items():
        if category == "INTERNSHIP":
            continue
        for kw in keywords:
            if kw.lower() in text:
                return category

    return "SOFTWARE_DEV"  # safe default


def extract_tags(job: dict) -> list:
    """Extract clean tag/skill list from the job dict."""
    skills = job.get("required_skills", [])
    if not isinstance(skills, list):
        return []
    return [
        s.strip() for s in skills
        if isinstance(s, str) and s.strip()
    ][:15]
