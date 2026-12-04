# File: backend/tests/support.py
# Author: Asifur Rahman
# Purpose: Test helper that gives each test an empty SQLite file or Postgres schema.

"""Give each test an empty database, on SQLite or Postgres.

With DATABASE_URL set (as in the Postgres CI job), each test gets its own
throwaway Postgres schema; otherwise a temporary SQLite file.
"""

from __future__ import annotations

import tempfile
from collections.abc import Callable
from pathlib import Path
from uuid import uuid4

import database


def use_fresh_database() -> Callable[[], None]:
    """Point database.py at an empty database; return a function that undoes it."""
    if database.DATABASE_URL:
        import psycopg

        schema = f"test_{uuid4().hex[:12]}"
        previous_schema = database.DB_SCHEMA
        database.DB_SCHEMA = schema

        def cleanup() -> None:
            database.DB_SCHEMA = previous_schema

            with psycopg.connect(database.DATABASE_URL, autocommit=True) as connection:
                connection.execute(f'DROP SCHEMA IF EXISTS "{schema}" CASCADE')

        return cleanup

    temp_dir = tempfile.TemporaryDirectory()
    previous_path = database.DB_PATH
    database.DB_PATH = Path(temp_dir.name) / "test.db"

    def cleanup() -> None:
        database.DB_PATH = previous_path
        temp_dir.cleanup()

    return cleanup
