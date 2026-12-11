import asyncio
import hashlib
import json
import uuid

from app.core.config import Settings
from app.models.post import (
    create_cycle,
    create_post,
    delete_pending_posts,
    find_completed_cycle_by_hash,
    list_posts_by_cycle_hash,
    update_cycle,
)
from app.schemas.marketing import (
    GenerateMarketingRequest,
    GenerateMarketingResponse,
    SelectedProductInput,
)
from app.services.llm_service import generate_post_with_gemini


def compute_cycle_hash(products: list[SelectedProductInput]) -> str:
    canonical = [
        {
            "product_id": p.product_id,
            "product_name": p.product_name,
            "description": p.description,
            "price": p.price,
            "total_sales": p.total_sales,
            "units_sold": p.units_sold,
            "average_rating": p.average_rating,
            "review_count": p.review_count,
            "reviews": [r.model_dump() for r in p.reviews],
        }
        for p in sorted(products, key=lambda item: item.product_id)
    ]
    encoded = json.dumps(canonical, sort_keys=True, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(encoded).hexdigest()


async def process_generation_cycle(
    request: GenerateMarketingRequest,
    settings: Settings,
) -> GenerateMarketingResponse:
    cycle_hash = (request.cycle_hash or "").strip() or compute_cycle_hash(request.products)
    products_dicts = [p.model_dump() for p in request.products]

    if not request.force:
        existing_cycle = find_completed_cycle_by_hash(cycle_hash)
        if existing_cycle is not None:
            existing_posts = list_posts_by_cycle_hash(cycle_hash)
            if existing_posts:
                skipped_cycle = create_cycle(
                    cycle_hash=cycle_hash,
                    trigger_source=request.trigger_source,
                    status="skipped_duplicate",
                    selected_products=products_dicts,
                    posts_created=0,
                    error_message="Skipped: selected product data unchanged since last generation cycle.",
                )
                return GenerateMarketingResponse(
                    cycle_id=skipped_cycle["id"],
                    cycle_hash=cycle_hash,
                    duplicate=True,
                    posts_created=0,
                    posts=existing_posts,
                )

    effective_hash = f"{cycle_hash}-{uuid.uuid4().hex[:8]}" if request.force else cycle_hash

    cycle = create_cycle(
        cycle_hash=effective_hash,
        trigger_source=request.trigger_source,
        status="running",
        selected_products=products_dicts,
        posts_created=0,
    )

    created_posts: list[dict] = []
    posts_created = 0
    try:
        variation_seed = uuid.uuid4().hex[:8] if request.force else None
        semaphore = asyncio.Semaphore(4)

        async def _generate_one(product: SelectedProductInput):
            async with semaphore:
                return product, await generate_post_with_gemini(
                    product, settings, variation_seed=variation_seed
                )

        generated_pairs = await asyncio.gather(*(_generate_one(p) for p in request.products))

        if request.force:
            delete_pending_posts()

        for product, generated in generated_pairs:
            post_row, inserted = create_post(
                cycle_id=cycle["id"],
                cycle_hash=effective_hash,
                product=product.model_dump(),
                generated=generated.model_dump(),
                llm_model=settings.gemini_model,
            )
            created_posts.append(post_row)
            if inserted:
                posts_created += 1

        update_cycle(cycle["id"], status="completed", posts_created=posts_created)
        return GenerateMarketingResponse(
            cycle_id=cycle["id"],
            cycle_hash=effective_hash,
            duplicate=False,
            posts_created=posts_created,
            posts=created_posts,
        )
    except Exception as exc:
        update_cycle(
            cycle["id"],
            status="failed",
            posts_created=posts_created,
            error_message=str(exc),
        )
        raise
