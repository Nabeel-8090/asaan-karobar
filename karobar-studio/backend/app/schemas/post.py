from typing import Literal
from pydantic import BaseModel, Field, field_validator

from app.schemas.marketing import normalize_hashtag

PostStatus = Literal["pending", "approved", "rejected", "published"]


class PostResponse(BaseModel):
    id: str
    cycle_id: str
    cycle_hash: str
    product_id: str
    product_name: str
    product_category: str
    product_price: float
    product_currency: str
    product_image_url: str
    product_description: str
    total_sales: float
    units_sold: int
    order_count: int
    average_rating: float
    review_count: int
    positive_review_pct: float
    performance_score: float
    headline: str
    caption: str
    hashtags: list[str]
    image_prompt: str
    llm_model: str
    status: PostStatus
    created_at: str
    updated_at: str


class PostUpdateRequest(BaseModel):
    headline: str | None = Field(default=None, min_length=3, max_length=160)
    caption: str = Field(..., min_length=10, max_length=1800)
    hashtags: list[str] = Field(default_factory=list, max_length=12)
    image_prompt: str | None = Field(default=None, max_length=1000)

    @field_validator("caption")
    @classmethod
    def clean_caption(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Caption cannot be empty.")
        return cleaned

    @field_validator("hashtags")
    @classmethod
    def clean_tags(cls, tags: list[str]) -> list[str]:
        result: list[str] = []
        seen: set[str] = set()
        for raw in tags:
            tag = normalize_hashtag(raw)
            if len(tag) > 1 and tag.lower() not in seen:
                seen.add(tag.lower())
                result.append(tag)
        return result


class PostStatusUpdateRequest(BaseModel):
    status: PostStatus


class DashboardStatsResponse(BaseModel):
    total_posts: int
    selected_products_count: int
    pending_approvals: int
    approved_posts: int
    rejected_posts: int
    published_posts: int
    latest_generation_date: str | None
    gemini_configured: bool
    gemini_model: str
    recent_posts: list[PostResponse]
    selected_products: list[dict]
