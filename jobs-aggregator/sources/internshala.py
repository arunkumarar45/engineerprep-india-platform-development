"""
Internshala source adapter.
Fetches verified student internships and fresher jobs in India.
Website: https://internshala.com
"""
from __future__ import annotations

import re
from datetime import datetime, timezone
from typing import List
import requests
from bs4 import BeautifulSoup

from sources import BaseSource, RawJob
from config import REQUEST_TIMEOUT, USER_AGENT

INTERNSHALA_URLS = [
    ("https://internshala.com/internships/computer-science-internship/", "INTERNSHIP"),
    ("https://internshala.com/internships/software-development-internship/", "INTERNSHIP"),
    ("https://internshala.com/internships/web-development-internship/", "INTERNSHIP"),
    ("https://internshala.com/jobs/computer-science-jobs/", "FULL_TIME"),
    ("https://internshala.com/jobs/fresher-jobs/", "FULL_TIME"),
]


def _parse_rupee_amount(text: str | None) -> tuple[int | None, int | None]:
    """Parse salary/stipend range e.g. '₹ 15,000 - 25,000 /month' or '₹ 3,00,000 - 4,50,000 /year'"""
    if not text:
        return None, None
    clean = text.replace(",", "").replace("₹", "")
    nums = [int(n) for n in re.findall(r"\b\d+\b", clean)]
    if not nums:
        return None, None
    if len(nums) == 1:
        return nums[0], nums[0]
    return nums[0], nums[1]


class InternshalaSource(BaseSource):
    source_name = "INTERNSHALA"

    def fetch(self) -> List[RawJob]:
        jobs: List[RawJob] = []
        seen_ids: set = set()

        headers = {
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        }

        for page_url, default_type in INTERNSHALA_URLS:
            try:
                self.log.info(f"Fetching {page_url}")
                resp = requests.get(page_url, headers=headers, timeout=REQUEST_TIMEOUT)
                if resp.status_code != 200:
                    self.log.warning(f"Failed with status {resp.status_code}")
                    continue

                soup = BeautifulSoup(resp.text, "html.parser")
                cards = soup.select(".individual_internship")
                self.log.info(f"  Parsed {len(cards)} cards from {page_url}")

                for c in cards:
                    # Title & link
                    title_el = (
                        c.select_one(".job-title-href")
                        or c.select_one(".heading_4_5 a")
                        or c.select_one("a.view_detail_button")
                    )
                    if not title_el:
                        continue

                    title = title_el.text.strip()
                    href = title_el.get("href", "")
                    if not href:
                        continue
                    if not href.startswith("http"):
                        href = f"https://internshala.com{href}"

                    # ID
                    match_id = re.search(r"(\d+)$", href)
                    jid = match_id.group(1) if match_id else href.split("/")[-1]
                    if jid in seen_ids:
                        continue
                    seen_ids.add(jid)

                    # Company
                    comp_el = c.select_one(".link_display_like_text") or c.select_one(".company_name")
                    company = re.sub(r"\s+", " ", comp_el.text).strip() if comp_el else "Partner Company"
                    company = re.sub(r"Actively hiring.*", "", company).strip()

                    # Location
                    loc_el = (
                        c.select_one(".location_link")
                        or c.select_one("#location_names a")
                        or c.select_one(".locations span")
                    )
                    location = loc_el.text.strip() if loc_el else "India"

                    # Work mode
                    card_text_lower = c.text.lower()
                    if "work from home" in card_text_lower or "remote" in card_text_lower:
                        work_mode = "REMOTE"
                    elif "hybrid" in card_text_lower:
                        work_mode = "HYBRID"
                    else:
                        work_mode = "ONSITE"

                    # Job Type
                    is_intern = "/internship/" in href or default_type == "INTERNSHIP"
                    job_type = "INTERNSHIP" if is_intern else "FULL_TIME"
                    exp_cat = "INTERNSHIP" if is_intern else "FRESHER"

                    # Stipend / Salary
                    stipend_el = c.select_one(".stipend") or c.select_one(".desktop-text")
                    stipend_str = stipend_el.text.strip() if stipend_el else ""
                    min_val, max_val = _parse_rupee_amount(stipend_str)

                    # Logo
                    logo_el = c.select_one(".internship_logo img") or c.select_one(".company_logo img")
                    logo_url = logo_el.get("src") if logo_el else None
                    if logo_url and not logo_url.startswith("http"):
                        logo_url = f"https://internshala.com{logo_url}"

                    # Description / Summary
                    desc = f"{title} opportunity at {company}. Location: {location}. Stipend/Compensation: {stipend_str or 'Disclosed on selection'}. Apply directly on Internshala."

                    # Extract common tech skills from title
                    skills = []
                    for s in ["Python", "Java", "Web Development", "React", "Node.js", "Full Stack", "Frontend", "Backend", "Data Science", "Machine Learning", "WordPress", "Android", "Flutter", "DevOps"]:
                        if s.lower() in title.lower():
                            skills.append(s)
                    if not skills:
                        skills = ["Engineering", "Computer Science"]

                    jobs.append(
                        RawJob(
                            source="INTERNSHALA",
                            source_job_id=jid,
                            title=title,
                            company=company,
                            location=location,
                            description=desc,
                            application_url=href,
                            source_url=href,
                            job_type=job_type,
                            work_mode=work_mode,
                            salary_min=min_val if not is_intern else None,
                            salary_max=max_val if not is_intern else None,
                            stipend=min_val if is_intern else None,
                            required_skills=skills,
                            posted_at=datetime.now(timezone.utc),
                            logo_url=logo_url,
                            experience_text=exp_cat,
                            raw={"url": href, "title": title, "company": company, "stipend": stipend_str},
                        )
                    )

            except Exception as e:
                self.log.error(f"Internshala fetch failed for {page_url}: {e}")

        self.log.info(f"Internshala total: {len(jobs)} jobs")
        return jobs
