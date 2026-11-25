"""
Remotive source adapter.
API: https://remotive.com/api/remote-jobs  (free, no key required)
"""
from __future__ import annotations

import requests
from datetime import datetime, timezone
from typing import List

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT


CATEGORIES = [
    "software-dev",
    "data",
    "devops",
    "qa",
]


class RemotiveSource(BaseSource):
    source_name = "REMOTIVE"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []
        seen_ids: set = set()

        for category in CATEGORIES:
            try:
                url = f"https://remotive.com/api/remote-jobs?category={category}&limit=100"
                self.log.info(f"Fetching {url}")
                resp = requests.get(
                    url,
                    timeout=REQUEST_TIMEOUT,
                    headers={"User-Agent": USER_AGENT},
                )
                resp.raise_for_status()
                data = resp.json()
                raw_list = data.get("jobs", [])
                self.log.info(f"  Category '{category}': {len(raw_list)} jobs")

                for item in raw_list:
                    jid = str(item.get("id", ""))
                    if jid in seen_ids:
                        continue
                    seen_ids.add(jid)

                    # Parse posted_at
                    posted_at = None
                    pub = item.get("publication_date") or item.get("date")
                    if pub:
                        try:
                            posted_at = datetime.fromisoformat(pub.replace("Z", "+00:00"))
                        except Exception:
                            pass

                    # Parse skills from tags
                    skills = item.get("tags", [])
                    if isinstance(skills, str):
                        skills = [s.strip() for s in skills.split(",") if s.strip()]

                    app_url = item.get("url") or item.get("apply_url") or ""
                    if not app_url:
                        continue

                    jobs.append(RawJob(
                        source="REMOTIVE",
                        source_job_id=jid,
                        title=item.get("title", "").strip(),
                        company=item.get("company_name", "").strip(),
                        location=item.get("candidate_required_location") or "Remote",
                        description=item.get("description", ""),
                        application_url=app_url,
                        source_url=app_url,
                        job_type="INTERNSHIP" if "intern" in item.get("title", "").lower() else "FULL_TIME",
                        work_mode="REMOTE",
                        required_skills=skills,
                        posted_at=posted_at,
                        experience_text=None,
                        raw=item,
                    ))

            except Exception as e:
                self.log.error(f"Remotive category '{category}' failed: {e}")

        self.log.info(f"Remotive total: {len(jobs)} jobs")
        return jobs
