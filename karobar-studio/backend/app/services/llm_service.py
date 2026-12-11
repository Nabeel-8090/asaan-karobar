import asyncio
import json
import httpx
from pydantic import ValidationError

from app.core.config import Settings
from app.schemas.marketing import LLMGeneratedPost, SelectedProductInput


class LLMConfigurationError(Exception):
    """Raised when GEMINI_API_KEY is missing or invalidly configured."""


class LLMGenerationError(Exception):
    """Raised when the Gemini API request or response validation fails."""


RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "headline": {"type": "STRING"},
        "caption": {"type": "STRING"},
        "hashtags": {
            "type": "ARRAY",
            "items": {"type": "STRING"},
        },
        "image_prompt": {"type": "STRING"},
    },
    "required": ["headline", "caption", "hashtags", "image_prompt"],
}


def build_marketing_prompt(
    product: SelectedProductInput,
    variation_seed: str | None = None,
) -> tuple[str, str]:
    system_instruction = (
        "You are an expert e-commerce marketing strategist for Asaan Karobar (NEON Store). "
        "Generate an engaging, factual social media marketing post strictly grounded in the "
        "provided product record. "
        "STRICT RULES:\n"
        "1. NEVER invent specifications, dimensions, materials, warranties, discounts, promo codes, "
        "sales figures, prices, ratings, or customer experiences not explicitly present in the input.\n"
        "2. Use Pakistani Rupees format (Rs.) matching the provided price when mentioning price.\n"
        "3. Return valid JSON matching the requested schema: headline, caption, hashtags (4-7 tags), "
        "and image_prompt (for a realistic product lifestyle photo)."
    )

    reviews_block = "No individual customer reviews attached."
    if product.reviews:
        lines = []
        for idx, rev in enumerate(product.reviews[:5], start=1):
            title_part = f'"{rev.title}" - ' if rev.title else ""
            lines.append(f"{idx}. {rev.customer_name} ({rev.rating}/5): {title_part}{rev.body}")
        reviews_block = "\n".join(lines)

    formatted_price = (
        f"Rs. {int(product.price):,}"
        if float(product.price).is_integer()
        else f"Rs. {product.price:,.2f}"
    )

    variation_line = (
        f"\nRegeneration directive (Variation ID: {variation_seed}): Write a fresh, distinct creative angle, hook, and headline different from prior drafts while strictly respecting all factual rules above.\n"
        if variation_seed
        else ""
    )

    user_prompt = (
        f"Create one social media marketing post for this top-performing product:\n\n"
        f"- Product ID: {product.product_id}\n"
        f"- Product Name: {product.product_name}\n"
        f"- Category: {product.category or 'General Store'}\n"
        f"- Price: {formatted_price} ({product.currency})\n"
        f"- Description: {product.description}\n"
        f"- Units Sold: {product.units_sold}\n"
        f"- Total Orders: {product.order_count}\n"
        f"- Total Sales Revenue: Rs. {product.total_sales:,.0f}\n"
        f"- Average Rating: {product.average_rating}/5\n"
        f"- Review Count: {product.review_count}\n"
        f"- Positive Review %: {product.positive_review_pct}%\n"
        f"- Performance Score: {product.performance_score}/100\n\n"
        f"Verified Customer Reviews:\n{reviews_block}\n"
        f"{variation_line}"
    )
    return system_instruction, user_prompt


async def generate_post_with_gemini(
    product: SelectedProductInput,
    settings: Settings,
    variation_seed: str | None = None,
) -> LLMGeneratedPost:
    if not settings.is_gemini_configured():
        raise LLMConfigurationError(
            "GEMINI_API_KEY is not configured in karobar-studio/backend/.env. "
            "Set a valid Google Gemini API key to generate AI marketing posts."
        )

    system_instruction, user_prompt = build_marketing_prompt(product, variation_seed=variation_seed)
    endpoint = f"{settings.gemini_api_base_url}/v1beta/models/{settings.gemini_model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": system_instruction}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.75,
            "responseMimeType": "application/json",
            "responseSchema": RESPONSE_SCHEMA,
        },
    }
    headers = {
        "Content-Type": "application/json",
        "x-goog-api-key": settings.gemini_api_key,
    }

    is_local_endpoint = settings.gemini_api_base_url.startswith(
        ("http://127.0.0.1", "http://localhost")
    )
    last_error: Exception | None = None
    async with httpx.AsyncClient(timeout=30.0, trust_env=not is_local_endpoint) as client:
        for attempt in range(1, 4):
            try:
                response = await client.post(endpoint, headers=headers, json=payload)
                if response.status_code in (429, 500, 502, 503, 504) and attempt < 3:
                    await asyncio.sleep(1.0 * attempt)
                    continue
                if response.status_code >= 400:
                    detail = response.text[:400]
                    raise LLMGenerationError(
                        f"Gemini API returned HTTP {response.status_code}: {detail}"
                    )

                body = response.json()
                candidates = body.get("candidates") or []
                if not candidates:
                    raise LLMGenerationError("Gemini API returned no candidates.")
                parts = candidates[0].get("content", {}).get("parts") or []
                text = "".join(part.get("text", "") for part in parts).strip()
                if not text:
                    raise LLMGenerationError("Gemini API returned an empty response body.")

                try:
                    return LLMGeneratedPost.model_validate_json(text)
                except ValidationError:
                    # Handle markdown code-fence wrapping if any model returns ```json ... ```
                    cleaned = text.strip()
                    if cleaned.startswith("```"):
                        cleaned = cleaned.split("\n", 1)[-1].rsplit("```", 1)[0].strip()
                    parsed = json.loads(cleaned)
                    return LLMGeneratedPost.model_validate(parsed)
            except (httpx.HTTPError, json.JSONDecodeError, ValidationError, LLMGenerationError) as exc:
                last_error = exc
                if attempt < 3 and isinstance(exc, httpx.HTTPError):
                    await asyncio.sleep(1.0 * attempt)
                    continue
                break

    raise LLMGenerationError(f"Failed to generate structured post via Gemini: {last_error}")
