"""
cache_db.py — L1 In-Memory + L2 SQLite Persistent TTL Cache

Thread-safe key-value cache with TTL expiration so company search results,
live job descriptions, and open role listings avoid redundant external API calls
while remaining fast and resilient offline.
"""

from __future__ import annotations

import json
import os
import sqlite3
import tempfile
import threading
import time
from typing import Any

_DEFAULT_CACHE_PATH = (
    os.path.join(tempfile.gettempdir(), "tonycv_cache.db")
    if os.getenv("VERCEL")
    else os.path.join(
        os.path.dirname(os.path.dirname(__file__)), "auth", "tonycv_cache.db"
    )
)
CACHE_DB_PATH = os.getenv("CACHE_DB_PATH", _DEFAULT_CACHE_PATH)

_LOCK = threading.Lock()
_MEMORY_CACHE: dict[tuple[str, str], tuple[float, Any]] = {}
_INITIALIZED = False


def _get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(CACHE_DB_PATH, timeout=15.0, check_same_thread=False)
    conn.execute("PRAGMA busy_timeout=5000;")
    conn.execute("PRAGMA journal_mode=WAL;")
    return conn


def init_cache_db() -> None:
    global _INITIALIZED
    if _INITIALIZED:
        return
    with _LOCK:
        if _INITIALIZED:
            return
        os.makedirs(os.path.dirname(CACHE_DB_PATH), exist_ok=True)
        conn = _get_conn()
        try:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS api_cache (
                    namespace TEXT NOT NULL,
                    cache_key TEXT NOT NULL,
                    payload_json TEXT NOT NULL,
                    expires_at REAL NOT NULL,
                    updated_at REAL NOT NULL,
                    PRIMARY KEY (namespace, cache_key)
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_api_cache_expires ON api_cache(expires_at)"
            )
            conn.commit()
            _INITIALIZED = True
        finally:
            conn.close()


def cache_get(namespace: str, key: str) -> Any | None:
    now = time.time()
    mem_key = (namespace, key)
    mem_hit = _MEMORY_CACHE.get(mem_key)
    if mem_hit:
        exp, payload = mem_hit
        if exp > now:
            return payload
        _MEMORY_CACHE.pop(mem_key, None)

    try:
        init_cache_db()
        conn = _get_conn()
        try:
            row = conn.execute(
                "SELECT payload_json, expires_at FROM api_cache WHERE namespace = ? AND cache_key = ?",
                (namespace, key),
            ).fetchone()
            if row and float(row[1]) > now:
                payload = json.loads(row[0])
                _MEMORY_CACHE[mem_key] = (float(row[1]), payload)
                return payload
        finally:
            conn.close()
    except Exception:
        return None
    return None


def cache_set(namespace: str, key: str, value: Any, ttl_seconds: int = 1800) -> None:
    now = time.time()
    expires_at = now + max(10, int(ttl_seconds))
    _MEMORY_CACHE[(namespace, key)] = (expires_at, value)
    try:
        init_cache_db()
        payload_json = json.dumps(value)
        with _LOCK:
            conn = _get_conn()
            try:
                conn.execute(
                    """
                    INSERT INTO api_cache (namespace, cache_key, payload_json, expires_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    ON CONFLICT(namespace, cache_key) DO UPDATE SET
                        payload_json = excluded.payload_json,
                        expires_at = excluded.expires_at,
                        updated_at = excluded.updated_at
                    """,
                    (namespace, key, payload_json, expires_at, now),
                )
                conn.commit()
            finally:
                conn.close()
    except Exception:
        pass


def cache_search_prefix(namespace: str, prefix: str, limit: int = 10) -> list[Any]:
    """Query cached values whose cache_key contains substring (offline fallback)."""
    results: list[Any] = []
    q = (prefix or "").strip().lower()
    if not q:
        return results
    try:
        init_cache_db()
        conn = _get_conn()
        try:
            rows = conn.execute(
                "SELECT cache_key, payload_json FROM api_cache WHERE namespace = ? AND cache_key LIKE ? ORDER BY updated_at DESC LIMIT ?",
                (namespace, f"%{q}%", limit),
            ).fetchall()
            for _, pj in rows:
                try:
                    results.append(json.loads(pj))
                except Exception:
                    pass
        finally:
            conn.close()
    except Exception:
        pass
    return results
