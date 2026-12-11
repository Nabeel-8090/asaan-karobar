import re
from typing import Literal
from pydantic import BaseModel, Field, field_validator


class CustomerReviewInput(BaseModel):
    customer_name: str = Field(..., min_length=1, max_length=120)
    rating: int = Field(..., ge=1, le=5)
    title: str = Field(default="", max_length=200)
    body: str = Field(..., min_length=1, max_length=1500)


class SelectedProductInput(BaseModel):
    product_id: str = Field(..., min_length=1, max_length=120)
    product_name: str = Field(..., min_length=1, max_length=240)
    description: str = Field(..., min_length=1, max_length=2000)
    category: str = Field(default="", max_length=120)
    price: float = Field(..., ge=0)
    currency: str = Field(default="PKR", max_length=12)
    image_url: str = Field(..., min_length=1, max_length=1000)
    total_sales: float = Field(default=0, ge=0)
    units_sold: int = Field(default=0, ge=0)
    order_count: int = Field(default=0, ge=0)
    average_rating: float = Field(default=0, ge=0, le=5)
    review_count: int = Field(default=0, ge=0)
    positive_review_pct: float = Field(default=0, ge=0, le=100)
    performance_score: float = Field(default=0, ge=0, le=100)
    reviews: list[CustomerReviewInput] = Field(default_factory=list, max_length=10)


class GenerateMarketingRequest(BaseModel):
    trigger_source: Literal["cron", "manual", "api"] = "api"
    cycle_hash: str | None = Field(default=None, max_length=128)
    force: bool = False
    products: list[SelectedProductInput] = Field(..., min_length=1, max_length=10)


def normalize_hashtag(raw: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9_]", "", raw.strip().lstrip("#"))
    return f"#{cleaned}" if cleaned else ""


class LLMGeneratedPost(BaseModel):
    headline: str = Field(..., min_length=4, max_length=160)
    caption: str = Field(..., min_length=20, max_length=1800)
    hashtags: list[str] = Field(..., min_length=3, max_length=10)
    image_prompt: str = Field(..., min_length=10, max_length=1000)

    @field_validator("headline", "caption", "image_prompt")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("hashtags")
    @classmethod
    def clean_hashtags(cls, tags: list[str]) -> list[str]:
        normalized: list[str] = []
        seen: set[str] = set()
        for raw in tags:
            tag = normalize_hashtag(raw)
            if len(tag) > 1 and tag.lower() not in seen:
                seen.add(tag.lower())
                normalized.append(tag)
        if len(normalized) < 3:
            raise ValueError("At least 3 valid hashtags are required.")
        return normalized[:10]


class GenerationCycleResponse(BaseModel):
    id: str
    cycle_hash: str
    trigger_source: str
    status: str
    selected_product_count: int
    posts_created: int
    selected_products: list[dict]
    error_message: str | None = None
    created_at: str


class GenerateMarketingResponse(BaseModel):
    cycle_id: str
    cycle_hash: str
    duplicate: bool
    posts_created: int
    posts: list[dict]
