"""psycopg2 connection — supports both local PostgreSQL and Neon (SSL)."""
from __future__ import annotations

import urllib.parse
import psycopg2
from psycopg2.extras import RealDictCursor
from config import DATABASE_URL
from logger import get_logger

log = get_logger("db")


def _parse_url(url: str, connect_timeout: int = 15) -> dict:
    """Parse postgresql:// URL into psycopg2 keyword args.
    Handles ?sslmode=require used by Neon and other hosted DBs.
    """
    parsed = urllib.parse.urlparse(url)
    qs = urllib.parse.parse_qs(parsed.query)
    params: dict = {
        "host":            parsed.hostname or "127.0.0.1",
        "port":            parsed.port or 5432,
        "dbname":          parsed.path.lstrip("/"),
        "user":            urllib.parse.unquote(parsed.username or ""),
        "password":        urllib.parse.unquote(parsed.password or ""),
        "connect_timeout": connect_timeout,
    }
    # Pass sslmode if present in query string (e.g. ?sslmode=require for Neon)
    if "sslmode" in qs:
        params["sslmode"] = qs["sslmode"][0]
    return params


def get_connection(connect_timeout: int = 15):
    params = _parse_url(DATABASE_URL, connect_timeout=connect_timeout)
    return psycopg2.connect(**params)


def get_dict_connection(connect_timeout: int = 15):
    """Connection that returns rows as dicts."""
    params = _parse_url(DATABASE_URL, connect_timeout=connect_timeout)
    conn = psycopg2.connect(**params, cursor_factory=RealDictCursor)
    return conn
