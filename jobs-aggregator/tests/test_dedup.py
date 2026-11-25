"""Tests for deduplication pipeline."""
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

import pytest
from pipeline.dedup import make_dedup_hash, is_duplicate


class TestDedupHash:
    def test_same_inputs_same_hash(self):
        h1 = make_dedup_hash("Acme Corp", "Junior Engineer", "Bengaluru")
        h2 = make_dedup_hash("Acme Corp", "Junior Engineer", "Bengaluru")
        assert h1 == h2

    def test_different_case_same_hash(self):
        h1 = make_dedup_hash("ACME CORP", "JUNIOR ENGINEER", "BENGALURU")
        h2 = make_dedup_hash("acme corp", "junior engineer", "bengaluru")
        assert h1 == h2

    def test_different_company_different_hash(self):
        h1 = make_dedup_hash("Acme", "Junior Engineer", "Bengaluru")
        h2 = make_dedup_hash("Beta", "Junior Engineer", "Bengaluru")
        assert h1 != h2

    def test_different_title_different_hash(self):
        h1 = make_dedup_hash("Acme", "Junior Engineer", "Bengaluru")
        h2 = make_dedup_hash("Acme", "Senior Engineer", "Bengaluru")
        assert h1 != h2

    def test_hash_is_string(self):
        h = make_dedup_hash("X", "Y", "Z")
        assert isinstance(h, str)
        assert len(h) == 64  # SHA-256 hex

    def test_special_chars_stripped(self):
        h1 = make_dedup_hash("Acme, Inc.", "Junior SWE!", "Bengaluru - IN")
        h2 = make_dedup_hash("Acme Inc", "Junior SWE", "Bengaluru IN")
        assert h1 == h2


class TestIsDuplicate:
    def test_found_in_set(self):
        h = make_dedup_hash("X", "Y", "Z")
        assert is_duplicate(h, {h, "other"}) is True

    def test_not_found_in_set(self):
        h = make_dedup_hash("X", "Y", "Z")
        assert is_duplicate(h, {"other_hash"}) is False

    def test_empty_hash_not_duplicate(self):
        assert is_duplicate("", {"abc"}) is False

    def test_empty_set_not_duplicate(self):
        h = make_dedup_hash("A", "B", "C")
        assert is_duplicate(h, set()) is False
