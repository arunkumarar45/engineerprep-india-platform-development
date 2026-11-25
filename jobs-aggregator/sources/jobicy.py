"""
Jobicy source adapter.
API: https://jobicy.com/api/v2/remote-jobs  (free, no key required)
"""
from __future__ import annotations

import requests
from datetime import datetime, timezone
from typing import List

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT


INDUSTRIES = ["engineering", "information-technology", "data-science"]


class JobicySource(BaseSource):
    source_name = "JOBICY"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []
        seen_ids: set = set()

        for industry in INDUSTRIES:
            try:
                url = f"https://jobicy.com/api/v2/remote-jobs?count=50&industry={industry}"
                self.log.info(f"Fetching {url}")
                resp = requests.get(
                    url,
                    timeout=REQUEST_TIMEOUT,
                    headers={"User-Agent": USER_AGENT},
                )
                resp.raise_for_status()
                data = resp.json()
                raw_list = data.get("jobs", [])
                self.log.info(f"  Industry '{industry}': {len(raw_list)} jobs")

                for item in raw_list:
                    jid = str(item.get("id", ""))
                    if jid in seen_ids:
                        continue
                    seen_ids.add(jid)

                    app_url = item.get("jobApply") or item.get("url") or ""
                    if not app_url:
                        continue

                    # Parse publishedAt
                    posted_at = None
                    pub = item.get("pubDate") or item.get("publishedAt")
                    if pub:
                        try:
                            posted_at = datetime.fromisoformat(pub.replace("Z", "+00:00"))
                        except Exception:
                            pass

                    skills = item.get("jobIndustry", [])
                    if isinstance(skills, str):
                        skills = [skills]

                    location = item.get("jobGeo") or item.get("jobLocation") or "Remote"

                    jobs.append(RawJob(
                        source="JOBICY",
                        source_job_id=jid,
                        title=(item.get("jobTitle") or "").strip(),
                        company=(item.get("companyName") or "").strip(),
                        location=location,
                        description=item.get("jobDescription", ""),
                        application_url=app_url,
                        source_url=item.get("jobExcerpt") or app_url,
                        job_type="INTERNSHIP" if "intern" in (item.get("jobTitle") or "").lower() else "FULL_TIME",
                        work_mode="REMOTE",
                        required_skills=skills[:15],
                        posted_at=posted_at,
                        experience_text=item.get("jobLevel"),
                        raw=item,
                    ))

            except Exception as e:
                self.log.error(f"Jobicy industry '{industry}' failed: {e}")

        self.log.info(f"Jobicy total: {len(jobs)} jobs")
        return jobs
