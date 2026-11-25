"""
Greenhouse ATS source adapter.
Public API: https://boards-api.greenhouse.io/v1/boards/{company}/jobs?content=true
No auth required for public job boards.
"""
from __future__ import annotations

import requests
from datetime import datetime, timezone
from typing import List

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT, GREENHOUSE_COMPANIES


class GreenhouseSource(BaseSource):
    source_name = "GREENHOUSE"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []

        for company in GREENHOUSE_COMPANIES:
            try:
                url = f"https://boards-api.greenhouse.io/v1/boards/{company}/jobs?content=true"
                self.log.info(f"Fetching {url}")
                resp = requests.get(
                    url,
                    timeout=REQUEST_TIMEOUT,
                    headers={"User-Agent": USER_AGENT},
                )
                if resp.status_code == 404:
                    self.log.warning(f"  {company}: 404 — company may have changed ATS")
                    continue
                resp.raise_for_status()
                data = resp.json()
                raw_list = data.get("jobs", [])
                self.log.info(f"  {company}: {len(raw_list)} jobs")

                for item in raw_list:
                    jid = str(item.get("id", ""))
                    app_url = item.get("absolute_url") or ""
                    if not app_url:
                        continue

                    # Location
                    loc_obj = item.get("location") or {}
                    location = loc_obj.get("name") or "India"

                    # Description from content
                    desc = ""
                    content = item.get("content") or ""
                    if content:
                        # Strip HTML roughly
                        import re
                        desc = re.sub(r'<[^>]+>', ' ', content).strip()

                    # Posted at
                    posted_at = None
                    updated = item.get("updated_at") or item.get("first_published")
                    if updated:
                        try:
                            posted_at = datetime.fromisoformat(updated.replace("Z", "+00:00"))
                        except Exception:
                            pass

                    # Departments → category hint
                    deps = item.get("departments", [])
                    dep_names = [d.get("name", "") for d in deps if isinstance(d, dict)]

                    title = item.get("title", "").strip()
                    if not title:
                        continue

                    jobs.append(RawJob(
                        source="GREENHOUSE",
                        source_job_id=f"{company}_{jid}",
                        title=title,
                        company=company.replace("-", " ").title(),
                        location=location,
                        description=desc,
                        application_url=app_url,
                        source_url=app_url,
                        job_type="INTERNSHIP" if "intern" in title.lower() else "FULL_TIME",
                        work_mode="REMOTE" if "remote" in location.lower() else "ONSITE",
                        required_skills=dep_names[:5],
                        posted_at=posted_at,
                        raw=item,
                    ))

            except Exception as e:
                self.log.error(f"Greenhouse '{company}' failed: {e}")

        self.log.info(f"Greenhouse total: {len(jobs)} jobs")
        return jobs
