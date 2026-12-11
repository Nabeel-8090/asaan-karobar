from datetime import datetime, timezone
import json
import sqlite3
from typing import Any
import uuid

from app.core.config import Settings
from app.database.connection import get_connection


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")


def _row_to_post(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    raw_hashtags = data.pop("hashtags_json", "[]")
    try:
        data["hashtags"] = json.loads(raw_hashtags)
    except Exception:
        data["hashtags"] = []
    return data


def _row_to_cycle(row: sqlite3.Row) -> dict[str, Any]:
    data = dict(row)
    raw_products = data.pop("selected_products_json", "[]")
    try:
        data["selected_products"] = json.loads(raw_products)
    except Exception:
        data["selected_products"] = []
    return data


def find_completed_cycle_by_hash(cycle_hash: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            """
            SELECT * FROM generation_cycles
            WHERE cycle_hash = ? AND status = 'completed'
            ORDER BY created_at DESC
            LIMIT 1
            """,
            (cycle_hash,),
        ).fetchone()
    return _row_to_cycle(row) if row else None


def create_cycle(
    cycle_hash: str,
    trigger_source: str,
    status: str,
    selected_products: list[dict[str, Any]],
    posts_created: int = 0,
    error_message: str | None = None,
) -> dict[str, Any]:
    cycle_id = f"CYC-{uuid.uuid4().hex[:10].upper()}"
    created_at = utc_now_iso()
    with get_connection() as conn:
        conn.execute(
            """
            INSERT INTO generation_cycles (
                id, cycle_hash, trigger_source, status,
                selected_product_count, posts_created, selected_products_json,
                error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                cycle_id,
                cycle_hash,
                trigger_source,
                status,
                len(selected_products),
                posts_created,
                json.dumps(selected_products),
                error_message,
                created_at,
            ),
        )
        row = conn.execute("SELECT * FROM generation_cycles WHERE id = ?", (cycle_id,)).fetchone()
    return _row_to_cycle(row)


def update_cycle(
    cycle_id: str,
    status: str,
    posts_created: int,
    error_message: str | None = None,
) -> dict[str, Any] | None:
    with get_connection() as conn:
        conn.execute(
            """
            UPDATE generation_cycles
            SET status = ?, posts_created = ?, error_message = ?
            WHERE id = ?
            """,
            (status, posts_created, error_message, cycle_id),
        )
        row = conn.execute("SELECT * FROM generation_cycles WHERE id = ?", (cycle_id,)).fetchone()
    return _row_to_cycle(row) if row else None


def create_post(
    cycle_id: str,
    cycle_hash: str,
    product: dict[str, Any],
    generated: dict[str, Any],
    llm_model: str,
) -> tuple[dict[str, Any], bool]:
    post_id = f"POST-{uuid.uuid4().hex[:10].upper()}"
    now = utc_now_iso()
    with get_connection() as conn:
        try:
            conn.execute(
                """
                INSERT INTO marketing_posts (
                    id, cycle_id, cycle_hash, product_id, product_name, product_category,
                    product_price, product_currency, product_image_url, product_description,
                    total_sales, units_sold, order_count, average_rating, review_count,
                    positive_review_pct, performance_score, headline, caption, hashtags_json,
                    image_prompt, llm_model, status, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
                """,
                (
                    post_id,
                    cycle_id,
                    cycle_hash,
                    product["product_id"],
                    product["product_name"],
                    product.get("category", ""),
                    product["price"],
                    product.get("currency", "PKR"),
                    product["image_url"],
                    product["description"],
                    product["total_sales"],
                    product.get("units_sold", 0),
                    product.get("order_count", 0),
                    product["average_rating"],
                    product["review_count"],
                    product.get("positive_review_pct", 0),
                    product["performance_score"],
                    generated["headline"],
                    generated["caption"],
                    json.dumps(generated["hashtags"]),
                    generated["image_prompt"],
                    llm_model,
                    now,
                    now,
                ),
            )
            row = conn.execute("SELECT * FROM marketing_posts WHERE id = ?", (post_id,)).fetchone()
            return _row_to_post(row), True
        except sqlite3.IntegrityError:
            existing = conn.execute(
                """
                SELECT * FROM marketing_posts
                WHERE cycle_hash = ? AND product_id = ?
                LIMIT 1
                """,
                (cycle_hash, product["product_id"]),
            ).fetchone()
            if existing is None:
                raise
            return _row_to_post(existing), False


def list_posts(status: str | None = None, q: str | None = None) -> list[dict[str, Any]]:
    clauses: list[str] = []
    params: list[Any] = []
    if status and status.lower() != "all":
        clauses.append("status = ?")
        params.append(status.lower())
    if q and q.strip():
        like = f"%{q.strip()}%"
        clauses.append("(product_name LIKE ? OR headline LIKE ? OR caption LIKE ? OR hashtags_json LIKE ?)")
        params.extend([like, like, like, like])

    where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_connection() as conn:
        rows = conn.execute(
            f"""
            SELECT * FROM marketing_posts
            {where_sql}
            ORDER BY created_at DESC
            """,
            params,
        ).fetchall()
    return [_row_to_post(r) for r in rows]


def list_posts_by_cycle_hash(cycle_hash: str) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM marketing_posts
            WHERE cycle_hash = ?
            ORDER BY performance_score DESC, created_at DESC
            """,
            (cycle_hash,),
        ).fetchall()
    return [_row_to_post(r) for r in rows]


def get_post_by_id(post_id: str) -> dict[str, Any] | None:
    with get_connection() as conn:
        row = conn.execute(
            "SELECT * FROM marketing_posts WHERE id = ?",
            (post_id,),
        ).fetchone()
    return _row_to_post(row) if row else None


def update_post_content(
    post_id: str,
    headline: str | None,
    caption: str,
    hashtags: list[str],
    image_prompt: str | None,
) -> dict[str, Any] | None:
    now = utc_now_iso()
    with get_connection() as conn:
        existing = conn.execute("SELECT * FROM marketing_posts WHERE id = ?", (post_id,)).fetchone()
        if not existing:
            return None
        new_headline = headline.strip() if headline is not None and headline.strip() else existing["headline"]
        new_image_prompt = (
            image_prompt.strip()
            if image_prompt is not None
            else existing["image_prompt"]
        )
        conn.execute(
            """
            UPDATE marketing_posts
            SET headline = ?, caption = ?, hashtags_json = ?, image_prompt = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_headline, caption.strip(), json.dumps(hashtags), new_image_prompt, now, post_id),
        )
        row = conn.execute("SELECT * FROM marketing_posts WHERE id = ?", (post_id,)).fetchone()
    return _row_to_post(row) if row else None


def update_post_status(post_id: str, status: str) -> dict[str, Any] | None:
    now = utc_now_iso()
    with get_connection() as conn:
        cur = conn.execute(
            """
            UPDATE marketing_posts
            SET status = ?, updated_at = ?
            WHERE id = ?
            """,
            (status, now, post_id),
        )
        if cur.rowcount == 0:
            return None
        row = conn.execute("SELECT * FROM marketing_posts WHERE id = ?", (post_id,)).fetchone()
    return _row_to_post(row) if row else None


def delete_pending_posts() -> int:
    with get_connection() as conn:
        cur = conn.execute("DELETE FROM marketing_posts WHERE status = 'pending'")
        return cur.rowcount


def list_cycles(limit: int = 50) -> list[dict[str, Any]]:
    with get_connection() as conn:
        rows = conn.execute(
            """
            SELECT * FROM generation_cycles
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    return [_row_to_cycle(r) for r in rows]


def get_dashboard_stats(settings: Settings) -> dict[str, Any]:
    with get_connection() as conn:
        counts_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_posts,
                SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_approvals,
                SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_posts,
                SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_posts,
                SUM(CASE WHEN status = 'published' THEN 1 ELSE 0 END) AS published_posts,
                MAX(created_at) AS latest_generation_date
            FROM marketing_posts
            """
        ).fetchone()

        recent_rows = conn.execute(
            """
            SELECT * FROM marketing_posts
            ORDER BY created_at DESC
            LIMIT 6
            """
        ).fetchall()

        latest_cycle_row = conn.execute(
            """
            SELECT * FROM generation_cycles
            WHERE status = 'completed'
            ORDER BY created_at DESC
            LIMIT 1
            """
        ).fetchone()
        if latest_cycle_row is None:
            latest_cycle_row = conn.execute(
                """
                SELECT * FROM generation_cycles
                WHERE selected_product_count > 0
                ORDER BY created_at DESC
                LIMIT 1
                """
            ).fetchone()

    latest_cycle = _row_to_cycle(latest_cycle_row) if latest_cycle_row else None
    selected_products = latest_cycle["selected_products"] if latest_cycle else []

    return {
        "total_posts": int(counts_row["total_posts"] or 0),
        "selected_products_count": len(selected_products),
        "pending_approvals": int(counts_row["pending_approvals"] or 0),
        "approved_posts": int(counts_row["approved_posts"] or 0),
        "rejected_posts": int(counts_row["rejected_posts"] or 0),
        "published_posts": int(counts_row["published_posts"] or 0),
        "latest_generation_date": counts_row["latest_generation_date"],
        "gemini_configured": settings.is_gemini_configured(),
        "gemini_model": settings.gemini_model,
        "recent_posts": [_row_to_post(r) for r in recent_rows],
        "selected_products": selected_products,
    }
