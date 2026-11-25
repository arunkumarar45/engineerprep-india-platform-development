"""Tests for the job filter pipeline."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import json
import pytest
from pipeline.filter import filter_job, _is_fresher_eligible, _is_too_old
from datetime import datetime, timezone, timedelta


def load_fixtures():
    path = os.path.join(os.path.dirname(__file__), "fixtures", "sample_jobs.json")
    with open(path) as f:
        return json.load(f)


FIXTURES = load_fixtures()


class TestFresherFilter:
    def test_fresher_job_passes(self):
        job = FIXTURES[0]  # Junior SWE
        eligible, cat = _is_fresher_eligible(job)
        assert eligible is True
        assert cat in ("0_1_YRS", "ENTRY_LEVEL", "FRESHER", "UNSPECIFIED")

    def test_senior_job_rejected(self):
        job = FIXTURES[1]  # Senior SWE
        eligible, cat = _is_fresher_eligible(job)
        assert eligible is False
        assert cat == "REJECTED_SENIOR"

    def test_internship_classified(self):
        job = FIXTURES[2]  # Intern
        eligible, cat = _is_fresher_eligible(job)
        assert eligible is True
        assert cat == "INTERNSHIP"

    def test_fresher_pattern_zero_one_years(self):
        job = {
            "title": "Software Engineer",
            "description": "Looking for candidates with 0-1 years of experience in Python."
        }
        eligible, cat = _is_fresher_eligible(job)
        assert eligible is True
        assert cat == "0_1_YRS"

    def test_reject_five_plus_years(self):
        job = {
            "title": "Engineer",
            "description": "Requires 5+ years of experience in backend development."
        }
        eligible, cat = _is_fresher_eligible(job)
        assert eligible is False

    def test_reject_lead_title(self):
        job = {
            "title": "Lead Engineer",
            "description": "Great opportunity for experienced engineers."
        }
        eligible, cat = _is_fresher_eligible(job)
        assert eligible is False


class TestFilterJob:
    def test_fresher_job_kept(self):
        job = {**FIXTURES[0], "work_mode": "REMOTE"}
        keep, reason, exp_cat = filter_job(job)
        assert keep is True
        assert reason == "ok"

    def test_senior_job_rejected(self):
        job = {**FIXTURES[1], "work_mode": "REMOTE"}
        keep, reason, exp_cat = filter_job(job)
        assert keep is False
        assert reason == "senior_role"

    def test_missing_url_rejected(self):
        job = {**FIXTURES[3], "work_mode": "REMOTE"}
        keep, reason, exp_cat = filter_job(job)
        assert keep is False
        assert reason == "missing_url"

    def test_missing_title_rejected(self):
        job = {
            "title": "", "company": "X", "application_url": "https://x.com",
            "work_mode": "REMOTE", "description": "", "location": "Remote"
        }
        keep, reason, _ = filter_job(job)
        assert keep is False
        assert reason == "missing_title"

    def test_too_old_rejected(self):
        old_date = datetime.now(timezone.utc) - timedelta(days=50)
        job = {
            "title": "Junior Dev", "company": "Co", "application_url": "https://x.com",
            "work_mode": "REMOTE", "description": "Entry level fresher role.",
            "location": "Remote", "posted_at": old_date
        }
        keep, reason, _ = filter_job(job)
        assert keep is False
        assert reason == "too_old"
