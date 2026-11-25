"""Tests for job normalizer."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from sources import RawJob
from pipeline.normalizer import normalize_job, _strip_html, _normalize_location


class TestStripHtml:
    def test_removes_tags(self):
        assert _strip_html("<p>Hello <b>world</b></p>") == "Hello world"

    def test_handles_empty(self):
        assert _strip_html("") == ""

    def test_handles_none(self):
        assert _strip_html(None) == ""

    def test_collapses_whitespace(self):
        assert _strip_html("<p>Hello   world</p>") == "Hello world"


class TestNormalizeLocation:
    def test_bangalore_to_bengaluru(self):
        assert _normalize_location("Bangalore") == "Bengaluru"

    def test_blr_to_bengaluru(self):
        assert _normalize_location("BLR") == "Bengaluru"

    def test_remote_preserved(self):
        assert _normalize_location("Remote") == "Remote"

    def test_wfh_to_remote(self):
        assert _normalize_location("Work From Home") == "Remote"

    def test_gurgaon_to_gurugram(self):
        assert _normalize_location("Gurgaon") == "Gurugram"

    def test_unknown_title_cased(self):
        result = _normalize_location("Jaipur")
        assert result == "Jaipur"


class TestNormalizeJob:
    def _make_raw(self, **kwargs):
        defaults = dict(
            source="TEST", source_job_id="t1", title="Junior SWE",
            company="Acme", location="Bangalore", description="<p>Fresher role</p>",
            application_url="https://example.com/apply", source_url="https://example.com/apply",
            job_type="FULL_TIME", work_mode="ONSITE", required_skills=["Python", "Java"],
        )
        defaults.update(kwargs)
        return RawJob(**defaults)

    def test_basic_normalization(self):
        raw = self._make_raw()
        job = normalize_job(raw)
        assert job["title"] == "Junior SWE"
        assert job["company"] == "Acme"
        assert job["location"] == "Bengaluru"   # Bangalore → Bengaluru
        assert "<p>" not in job["description"]  # HTML stripped

    def test_skills_deduplicated(self):
        raw = self._make_raw(required_skills=["Python", "Python", "Java"])
        job = normalize_job(raw)
        assert job["required_skills"].count("Python") == 1

    def test_internship_type(self):
        raw = self._make_raw(title="Software Development Intern", job_type="INTERNSHIP")
        job = normalize_job(raw)
        assert job["opportunity_type"] == "INTERNSHIP"

    def test_work_mode_remote(self):
        raw = self._make_raw(work_mode="REMOTE", location="Remote")
        job = normalize_job(raw)
        assert job["work_mode"] == "REMOTE"

    def test_short_description_truncated(self):
        long_desc = "Entry level role. " * 50  # > 300 chars
        raw = self._make_raw(description=long_desc)
        job = normalize_job(raw)
        assert len(job["short_description"]) <= 305  # allow minor overage at sentence boundary
