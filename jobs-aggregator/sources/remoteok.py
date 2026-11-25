"""
RemoteOK source adapter.
API: https://remoteok.com/api  (free, no key — STRICT 1 req/min rate limit)
"""
from __future__ import annotations

import time
import requests
from datetime import datetime, timezone
from typing import List

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT, REMOTEOK_DELAY


class RemoteOKSource(BaseSource):
    source_name = "REMOTEOK"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []
        try:
            # RemoteOK requires a real browser-like UA and has rate limits
            self.log.info("Fetching https://remoteok.com/api")
            resp = requests.get(
                "https://remoteok.com/api",
                timeout=REQUEST_TIMEOUT,
                headers={
                    "User-Agent": "Mozilla/5.0 (compatible; EngineerPrep-India-JobBot/1.0)",
                    "Accept": "application/json",
                },
            )
            resp.raise_for_status()
            raw_list = resp.json()

            # First item is legal/metadata notice — skip it
            if raw_list and isinstance(raw_list[0], dict) and "legal" in raw_list[0]:
                raw_list = raw_list[1:]

            for item in raw_list:
                if not isinstance(item, dict):
                    continue

                jid = str(item.get("id", ""))
                app_url = item.get("apply_url") or item.get("url") or ""
                if not app_url:
                    continue

                # Parse epoch timestamp
                posted_at = None
                epoch = item.get("epoch") or item.get("date")
                if isinstance(epoch, (int, float)):
                    posted_at = datetime.fromtimestamp(epoch, tz=timezone.utc)

                tags = item.get("tags", [])
                skills = tags if isinstance(tags, list) else []

                jobs.append(RawJob(
                    source="REMOTEOK",
                    source_job_id=jid,
                    title=(item.get("position") or item.get("title") or "").strip(),
                    company=(item.get("company") or "").strip(),
                    location="Remote",
                    description=item.get("description", ""),
                    application_url=app_url,
                    source_url=f"https://remoteok.com/remote-jobs/{jid}",
                    job_type="INTERNSHIP" if any("intern" in str(t).lower() for t in tags) else "FULL_TIME",
                    work_mode="REMOTE",
                    required_skills=[str(t) for t in skills[:15]],
                    posted_at=posted_at,
                    raw=item,
                ))

        except Exception as e:
            self.log.error(f"RemoteOK fetch failed: {e}")

        self.log.info(f"RemoteOK total: {len(jobs)} jobs")
        return jobs
