"""
LinkedIn source adapter.
Fetches fresher & entry-level engineering jobs and internships in India from LinkedIn public job listings.
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import List
import requests
from bs4 import BeautifulSoup

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT

LINKEDIN_QUERIES = [
    "keywords=Software+Engineer+Fresher&location=India&f_E=1%2C2",
    "keywords=Junior+Software+Engineer&location=India",
    "keywords=Software+Engineer+Intern&location=India",
    "keywords=Frontend+Developer+Fresher&location=India",
    "keywords=Python+Developer+Fresher&location=India",
    "keywords=Data+Analyst+Fresher&location=India",
]


class LinkedInSource(BaseSource):
    source_name = "LINKEDIN"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []
        seen_ids: set = set()

        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        }

        for query in LINKEDIN_QUERIES:
            url = f"https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search?{query}&start=0"
            try:
                import time
                time.sleep(1.2)
                self.log.info(f"Fetching LinkedIn query: {query[:45]}...")
                resp = requests.get(url, headers=headers, timeout=REQUEST_TIMEOUT)
                if resp.status_code != 200:
                    self.log.warning(f"Status {resp.status_code} for query: {query}")
                    continue

                soup = BeautifulSoup(resp.text, "html.parser")
                cards = soup.select("li")
                self.log.info(f"  Parsed {len(cards)} LinkedIn cards")

                for c in cards:
                    title_el = c.select_one(".base-search-card__title")
                    comp_el = c.select_one(".base-search-card__subtitle")
                    loc_el = c.select_one(".job-search-card__location")
                    link_el = c.select_one(".base-card__full-link")

                    if not title_el or not link_el:
                        continue

                    title = title_el.text.strip()
                    raw_href = link_el.get("href", "")
                    if not raw_href:
                        continue

                    # Clean tracking parameters from URL
                    clean_url = raw_href.split("?")[0].strip()
                    if not clean_url.startswith("http"):
                        clean_url = f"https://www.linkedin.com{clean_url}"

                    # Extract job ID
                    match_id = re.search(r"-(\d+)$", clean_url)
                    jid = match_id.group(1) if match_id else clean_url.split("/")[-1]
                    if jid in seen_ids:
                        continue
                    seen_ids.add(jid)

                    company = comp_el.text.strip() if comp_el else "Tech Company"
                    location = loc_el.text.strip() if loc_el else "India"

                    # Posted date
                    time_el = c.select_one("time")
                    posted_at = None
                    if time_el and time_el.get("datetime"):
                        try:
                            posted_at = datetime.fromisoformat(time_el["datetime"]).replace(tzinfo=timezone.utc)
                        except Exception:
                            pass
                    if not posted_at:
                        posted_at = datetime.now(timezone.utc)

                    # Logo
                    img_el = c.select_one("img")
                    logo_url = None
                    if img_el:
                        logo_url = img_el.get("data-delayed-url") or img_el.get("src")
                        if logo_url and not logo_url.startswith("http"):
                            logo_url = None

                    # Work mode & Job type
                    title_lower = title.lower()
                    is_intern = "intern" in title_lower or "internship" in title_lower
                    job_type = "INTERNSHIP" if is_intern else "FULL_TIME"
                    exp_cat = "INTERNSHIP" if is_intern else "FRESHER"
                    work_mode = "REMOTE" if "remote" in location.lower() or "remote" in title_lower else "ONSITE"

                    # Required skills inference from title
                    skills = []
                    for s in ["Python", "Java", "React", "Node.js", "C++", "AWS", "SQL", "Machine Learning", "Data Analysis", "DevOps"]:
                        if s.lower() in title_lower:
                            skills.append(s)
                    if not skills:
                        skills = ["Software Engineering"]

                    desc = f"{title} at {company} in {location}. Verified entry-level position listed on LinkedIn. Apply directly on LinkedIn."

                    jobs.append(
                        RawJob(
                            source="LINKEDIN",
                            source_job_id=jid,
                            title=title,
                            company=company,
                            location=location,
                            description=desc,
                            application_url=clean_url,
                            source_url=clean_url,
                            job_type=job_type,
                            work_mode=work_mode,
                            salary_min=None,
                            salary_max=None,
                            stipend=None,
                            required_skills=skills,
                            posted_at=posted_at,
                            logo_url=logo_url,
                            experience_text=exp_cat,
                            raw={"url": clean_url, "title": title, "company": company, "location": location},
                        )
                    )

            except Exception as e:
                self.log.error(f"LinkedIn fetch failed for query {query}: {e}")

        self.log.info(f"LinkedIn total: {len(jobs)} jobs")
        return jobs
