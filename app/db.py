"""SQLite storage for the maintenance shift team app."""
from __future__ import annotations

import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Iterator

DEFAULT_PATH = Path(__file__).resolve().parent.parent / "data" / "baotri.sqlite3"

SCHEMA = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS members (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    role          TEXT NOT NULL DEFAULT 'Kỹ thuật viên cơ khí',
    shift         TEXT NOT NULL DEFAULT 'C1' CHECK (shift IN ('C1','C2','C3')),
    skill         TEXT NOT NULL DEFAULT '',
    phone         TEXT NOT NULL DEFAULT '',
    username      TEXT UNIQUE,
    password_hash TEXT,
    access        TEXT NOT NULL DEFAULT 'staff' CHECK (access IN ('manager','staff')),
    created_at    TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    member_id  INTEGER NOT NULL REFERENCES members(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    code       TEXT NOT NULL DEFAULT '',
    name       TEXT NOT NULL,
    owner_id   INTEGER REFERENCES members(id) ON DELETE SET NULL,
    start      TEXT,
    end        TEXT,
    status     TEXT NOT NULL DEFAULT 'plan' CHECK (status IN ('plan','run','done','stop')),
    note       TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS tasks (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    title        TEXT NOT NULL,
    type         TEXT NOT NULL DEFAULT 'PM' CHECK (type IN ('PM','CM','KT','CT')),
    equipment    TEXT NOT NULL DEFAULT '',
    date         TEXT NOT NULL,
    shift        TEXT NOT NULL CHECK (shift IN ('C1','C2','C3')),
    assignee_id  INTEGER REFERENCES members(id) ON DELETE SET NULL,
    project_id   INTEGER REFERENCES projects(id) ON DELETE SET NULL,
    hours        REAL NOT NULL DEFAULT 1,
    downtime_min INTEGER NOT NULL DEFAULT 0,
    priority     TEXT NOT NULL DEFAULT 'tb' CHECK (priority IN ('cao','tb','thap')),
    status       TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','doing','done','hold')),
    note         TEXT NOT NULL DEFAULT '',
    created_at   TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_date ON tasks(date, shift);
CREATE INDEX IF NOT EXISTS idx_tasks_assignee ON tasks(assignee_id);
"""


def db_path() -> Path:
    return Path(os.environ.get("BAOTRI_DB", DEFAULT_PATH))


def connect() -> sqlite3.Connection:
    path = db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    # One connection per request; FastAPI may open it in one worker thread and use it in another.
    conn = sqlite3.connect(path, check_same_thread=False, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    with connect() as conn:
        conn.executescript(SCHEMA)


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = connect()
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()
