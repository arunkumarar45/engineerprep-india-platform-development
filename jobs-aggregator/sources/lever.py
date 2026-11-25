"""
Lever ATS source adapter.
Public API: https://api.lever.co/v0/postings/{company}?mode=json
No auth required for public job boards.
"""
from __future__ import annotations

import requests
from datetime import datetime, timezone
from typing import List

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT, LEVER_COMPANIES


class LeverSource(BaseSource):
    source_name = "LEVER"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []

        for company in LEVER_COMPANIES:
            try:
                url = f"https://api.lever.co/v0/postings/{company}?mode=json"
                self.log.info(f"Fetching {url}")
                resp = requests.get(
                    url,
                    timeout=REQUEST_TIMEOUT,
                    headers={"User-Agent": USER_AGENT},
                )
                if resp.status_code in (404, 403):
                    self.log.warning(f"  {company}: {resp.status_code} — skipping")
                    continue
                resp.raise_for_status()
                raw_list = resp.json()
                if not isinstance(raw_list, list):
                    raw_list = raw_list.get("postings", []) if isinstance(raw_list, dict) else []
                self.log.info(f"  {company}: {len(raw_list)} jobs")

                for item in raw_list:
                    jid = item.get("id") or ""
                    app_url = item.get("applyUrl") or item.get("hostedUrl") or ""
                    if not app_url:
                        continue

                    # Location
                    loc_obj = item.get("workplaceType") or ""
                    categories = item.get("categories") or {}
                    location = categories.get("location") or categories.get("city") or "India"
                    if loc_obj == "remote":
                        location = "Remote"

                    # Description
                    desc_parts = []
                    desc_obj = item.get("descriptionPlain") or item.get("description") or ""
                    if desc_obj:
                        import re
                        desc_parts.append(re.sub(r'<[^>]+>', ' ', str(desc_obj)).strip())
                    desc = "\n".join(desc_parts)

                    # Posted at (epoch ms)
                    posted_at = None
                    epoch_ms = item.get("createdAt")
                    if isinstance(epoch_ms, (int, float)):
                        posted_at = datetime.fromtimestamp(epoch_ms / 1000, tz=timezone.utc)

                    # Skills from tags
                    tags = item.get("tags", [])
                    skills = [str(t) for t in tags if isinstance(t, str)]

                    title = item.get("text", "").strip()
                    if not title:
                        continue

                    work_mode = "REMOTE" if loc_obj == "remote" else (
                        "HYBRID" if loc_obj == "hybrid" else "ONSITE"
                    )

                    jobs.append(RawJob(
                        source="LEVER",
                        source_job_id=f"{company}_{jid}",
                        title=title,
                        company=company.replace("-", " ").title(),
                        location=location,
                        description=desc,
                        application_url=app_url,
                        source_url=item.get("hostedUrl") or app_url,
                        job_type="INTERNSHIP" if "intern" in title.lower() else "FULL_TIME",
                        work_mode=work_mode,
                        required_skills=skills[:10],
                        posted_at=posted_at,
                        raw=item,
                    ))

            except Exception as e:
                self.log.error(f"Lever '{company}' failed: {e}")

        self.log.info(f"Lever total: {len(jobs)} jobs")
        return jobs
