from contextlib import contextmanager
from pathlib import Path
import sqlite3
from typing import Iterator

from app.core.config import get_settings


@contextmanager
def get_connection(db_path: Path | None = None) -> Iterator[sqlite3.Connection]:
    resolved_path = db_path or get_settings().database_path
    resolved_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(resolved_path), timeout=15.0)
    conn.row_factory = sqlite3.Row
    try:
        conn.execute("PRAGMA foreign_keys = ON;")
        conn.execute("PRAGMA journal_mode = WAL;")
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db(db_path: Path | None = None) -> None:
    with get_connection(db_path) as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS generation_cycles (
                id TEXT PRIMARY KEY,
                cycle_hash TEXT NOT NULL,
                trigger_source TEXT NOT NULL,
                status TEXT NOT NULL,
                selected_product_count INTEGER NOT NULL DEFAULT 0,
                posts_created INTEGER NOT NULL DEFAULT 0,
                selected_products_json TEXT NOT NULL DEFAULT '[]',
                error_message TEXT,
                created_at TEXT NOT NULL
            );

            CREATE INDEX IF NOT EXISTS idx_cycles_hash_status
                ON generation_cycles (cycle_hash, status);

            CREATE TABLE IF NOT EXISTS marketing_posts (
                id TEXT PRIMARY KEY,
                cycle_id TEXT NOT NULL,
                cycle_hash TEXT NOT NULL,
                product_id TEXT NOT NULL,
                product_name TEXT NOT NULL,
                product_category TEXT NOT NULL DEFAULT '',
                product_price REAL NOT NULL DEFAULT 0,
                product_currency TEXT NOT NULL DEFAULT 'PKR',
                product_image_url TEXT NOT NULL DEFAULT '',
                product_description TEXT NOT NULL DEFAULT '',
                total_sales REAL NOT NULL DEFAULT 0,
                units_sold INTEGER NOT NULL DEFAULT 0,
                order_count INTEGER NOT NULL DEFAULT 0,
                average_rating REAL NOT NULL DEFAULT 0,
                review_count INTEGER NOT NULL DEFAULT 0,
                positive_review_pct REAL NOT NULL DEFAULT 0,
                performance_score REAL NOT NULL DEFAULT 0,
                headline TEXT NOT NULL,
                caption TEXT NOT NULL,
                hashtags_json TEXT NOT NULL DEFAULT '[]',
                image_prompt TEXT NOT NULL DEFAULT '',
                llm_model TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'pending',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (cycle_id) REFERENCES generation_cycles(id) ON DELETE CASCADE,
                UNIQUE (cycle_hash, product_id)
            );

            CREATE INDEX IF NOT EXISTS idx_posts_status
                ON marketing_posts (status);

            CREATE INDEX IF NOT EXISTS idx_posts_created_at
                ON marketing_posts (created_at DESC);
            """
        )
