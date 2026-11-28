"""Unit tests for scheduler trigger detection & DB writer helpers."""
import os
import sys
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from db.connection import _parse_url
from db.writer import (
    ensure_schema,
    expire_old_jobs,
    record_automation_execution,
    sanitize_source_urls,
)
from scheduler import _detect_trigger


class TestConnectionParsing:
    def test_parses_neon_sslmode(self):
        params = _parse_url(
            "postgresql://user:pass@ep-test.aws.neon.tech:5432/neondb?sslmode=require"
        )
        assert params["host"] == "ep-test.aws.neon.tech"
        assert params["dbname"] == "neondb"
        assert params["sslmode"] == "require"
        assert params["connect_timeout"] == 15


class TestTriggerDetection:
    def test_explicit_cli_override(self):
        assert _detect_trigger("manual") == "MANUAL"

    def test_github_schedule_event(self):
        with patch.dict(os.environ, {"GITHUB_EVENT_NAME": "schedule"}, clear=False):
            assert _detect_trigger(None) == "SCHEDULE"

    def test_github_dispatch_event(self):
        with patch.dict(os.environ, {"GITHUB_EVENT_NAME": "workflow_dispatch"}, clear=False):
            assert _detect_trigger(None) == "MANUAL"


class TestWriterMaintenance:
    def _mock_conn(self, rowcount=2, fetchone_val=("rule-uuid",)):
        conn = MagicMock()
        cur = MagicMock()
        cur.rowcount = rowcount
        cur.fetchone.return_value = fetchone_val
        conn.cursor.return_value.__enter__.return_value = cur
        return conn, cur

    def test_ensure_schema_commits_without_closing_caller_conn(self):
        conn, cur = self._mock_conn()
        ensure_schema(conn=conn)
        assert cur.execute.call_count == 2
        conn.commit.assert_called_once()
        conn.close.assert_not_called()

    def test_sanitize_source_urls_returns_rowcount(self):
        conn, cur = self._mock_conn(rowcount=5)
        fixed = sanitize_source_urls(conn=conn)
        assert fixed == 5
        sql = cur.execute.call_args[0][0]
        assert "NOT LIKE 'http%'" in sql
        conn.commit.assert_called_once()

    def test_expire_old_jobs_targets_open_and_pending(self):
        conn, cur = self._mock_conn(rowcount=3)
        expired = expire_old_jobs(max_age_days=60, conn=conn)
        assert expired == 3
        sql = cur.execute.call_args[0][0]
        assert "status IN ('OPEN', 'PENDING')" in sql
        conn.commit.assert_called_once()

    def test_record_automation_execution_writes_rule_and_log(self):
        conn, cur = self._mock_conn(fetchone_val=("rule-123",))
        record_automation_execution(
            totals={"inserted": 10, "expired": 1},
            duration_seconds=4.2,
            trigger_source="SCHEDULE",
            conn=conn,
        )
        assert cur.execute.call_count == 3  # select rule, update rule, insert execution
        conn.commit.assert_called_once()
