"""
pr_store.py — SQLite persistence layer for PR evaluation results.
Thread-safe with a module-level lock. Uses only stdlib sqlite3.
"""

import os
import json
import sqlite3
import threading
import datetime

DB_PATH = os.path.join(os.path.dirname(__file__), "pr_results.db")

_lock = threading.Lock()


def _get_conn():
    """Return a new SQLite connection (check_same_thread=False for daemon threads)."""
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    """Create the pr_results table if it doesn't exist."""
    with _lock:
        with _get_conn() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS pr_results (
                    pr_id           INTEGER PRIMARY KEY,
                    repo            TEXT NOT NULL,
                    base_model      TEXT NOT NULL,
                    ft_model        TEXT NOT NULL,
                    status          TEXT DEFAULT 'pending',
                    created_at      TEXT NOT NULL,
                    completed_at    TEXT,
                    report_json     TEXT,
                    comment_posted  INTEGER DEFAULT 0
                )
            """)
            conn.commit()


def create_pr_record(pr_id: int, repo: str, base_model: str, ft_model: str) -> bool:
    """
    Insert a new row with status='pending'.
    Returns True on success, False if pr_id already exists.
    """
    with _lock:
        try:
            with _get_conn() as conn:
                conn.execute(
                    """INSERT INTO pr_results 
                       (pr_id, repo, base_model, ft_model, status, created_at)
                       VALUES (?, ?, ?, ?, 'pending', ?)""",
                    (pr_id, repo, base_model, ft_model,
                     datetime.datetime.utcnow().isoformat())
                )
                conn.commit()
            return True
        except sqlite3.IntegrityError:
            return False


def update_pr_status(pr_id: int, status: str):
    """
    Update the status field. If status='complete', also set completed_at.
    """
    with _lock:
        with _get_conn() as conn:
            if status == "complete":
                conn.execute(
                    "UPDATE pr_results SET status=?, completed_at=? WHERE pr_id=?",
                    (status, datetime.datetime.utcnow().isoformat(), pr_id)
                )
            else:
                conn.execute(
                    "UPDATE pr_results SET status=? WHERE pr_id=?",
                    (status, pr_id)
                )
            conn.commit()


def save_pr_report(pr_id: int, report: dict):
    """
    Serialize report to JSON and save. Sets status='complete' + completed_at.
    """
    with _lock:
        with _get_conn() as conn:
            conn.execute(
                """UPDATE pr_results 
                   SET report_json=?, status='complete', completed_at=?
                   WHERE pr_id=?""",
                (json.dumps(report), datetime.datetime.utcnow().isoformat(), pr_id)
            )
            conn.commit()


def get_pr_record(pr_id: int) -> dict | None:
    """
    Return full row as dict with report_json deserialized.
    Returns None if not found.
    """
    with _lock:
        with _get_conn() as conn:
            row = conn.execute(
                "SELECT * FROM pr_results WHERE pr_id=?", (pr_id,)
            ).fetchone()
            if row is None:
                return None
            record = dict(row)
            if record.get("report_json"):
                record["report_json"] = json.loads(record["report_json"])
            return record


def get_pr_status(pr_id: int) -> str | None:
    """Return just the status string, or None if not found."""
    with _lock:
        with _get_conn() as conn:
            row = conn.execute(
                "SELECT status FROM pr_results WHERE pr_id=?", (pr_id,)
            ).fetchone()
            return row["status"] if row else None


def mark_comment_posted(pr_id: int):
    """Set comment_posted = 1 for the given PR."""
    with _lock:
        with _get_conn() as conn:
            conn.execute(
                "UPDATE pr_results SET comment_posted=1 WHERE pr_id=?",
                (pr_id,)
            )
            conn.commit()


# Auto-initialize DB on import
init_db()
