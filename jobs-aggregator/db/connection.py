"""psycopg2 connection to local PostgreSQL."""
from __future__ import annotations

import urllib.parse
import psycopg2
from psycopg2.extras import RealDictCursor
from config import DATABASE_URL
from logger import get_logger

log = get_logger("db")


def _parse_url(url: str) -> dict:
    """Parse postgresql:// URL into psycopg2 keyword args."""
    parsed = urllib.parse.urlparse(url)
    return {
        "host":     parsed.hostname or "127.0.0.1",
        "port":     parsed.port or 5432,
        "dbname":   parsed.path.lstrip("/"),
        "user":     urllib.parse.unquote(parsed.username or ""),
        "password": urllib.parse.unquote(parsed.password or ""),
    }


def get_connection():
    params = _parse_url(DATABASE_URL)
    return psycopg2.connect(**params)


def get_dict_connection():
    """Connection that returns rows as dicts."""
    params = _parse_url(DATABASE_URL)
    conn = psycopg2.connect(**params, cursor_factory=RealDictCursor)
    return conn
