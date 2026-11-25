"""
Arbeitnow source adapter.
API: https://www.arbeitnow.com/api/job-board-api  (free, no key required)
"""
from __future__ import annotations

import requests
from datetime import datetime, timezone
from typing import List

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT


class ArbeitnowSource(BaseSource):
    source_name = "ARBEITNOW"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []
        page = 1
        max_pages = 5  # each page has 15 jobs; 5 pages = 75 max

        while page <= max_pages:
            try:
                url = f"https://www.arbeitnow.com/api/job-board-api?page={page}"
                self.log.info(f"Fetching {url}")
                resp = requests.get(
                    url,
                    timeout=REQUEST_TIMEOUT,
                    headers={"User-Agent": USER_AGENT},
                )
                resp.raise_for_status()
                data = resp.json()
                raw_list = data.get("data", [])

                if not raw_list:
                    break

                for item in raw_list:
                    slug = item.get("slug", "") or str(item.get("id", ""))
                    app_url = item.get("url") or ""
                    if not app_url:
                        continue

                    # Determine work mode
                    is_remote = item.get("remote", False)
                    work_mode = "REMOTE" if is_remote else "ONSITE"

                    # Tags → skills
                    tags = item.get("tags", [])
                    skills = tags if isinstance(tags, list) else []

                    # Posted at from created_at (unix timestamp)
                    posted_at = None
                    ca = item.get("created_at")
                    if isinstance(ca, (int, float)):
                        posted_at = datetime.fromtimestamp(ca, tz=timezone.utc)
                    elif isinstance(ca, str):
                        try:
                            posted_at = datetime.fromisoformat(ca.replace("Z", "+00:00"))
                        except Exception:
                            pass

                    title = item.get("title", "").strip()
                    company = item.get("company_name", "").strip()
                    location = item.get("location", "Remote").strip() or "Remote"
                    desc = item.get("description", "")

                    if not title or not company:
                        continue

                    jobs.append(RawJob(
                        source="ARBEITNOW",
                        source_job_id=slug,
                        title=title,
                        company=company,
                        location=location,
                        description=desc,
                        application_url=app_url,
                        source_url=app_url,
                        job_type="INTERNSHIP" if "intern" in title.lower() else "FULL_TIME",
                        work_mode=work_mode,
                        required_skills=skills[:15],
                        posted_at=posted_at,
                        raw=item,
                    ))

                page += 1

            except Exception as e:
                self.log.error(f"Arbeitnow page {page} failed: {e}")
                break

        self.log.info(f"Arbeitnow total: {len(jobs)} jobs")
        return jobs
