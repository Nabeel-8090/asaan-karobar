import hmac
from fastapi import APIRouter, Depends, Header, HTTPException, status
import httpx
from pydantic import BaseModel

from app.core.config import Settings, get_settings
from app.schemas.marketing import GenerateMarketingRequest, GenerateMarketingResponse
from app.services.llm_service import LLMConfigurationError, LLMGenerationError
from app.services.post_generator import process_generation_cycle

router = APIRouter(prefix="/api/marketing", tags=["marketing"])


def require_api_key(
    x_api_key: str | None = Header(default=None, alias="x-api-key"),
    settings: Settings = Depends(get_settings),
) -> None:
    supplied = (x_api_key or "").strip()
    if not supplied or not hmac.compare_digest(supplied, settings.karobar_api_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Unauthorized: valid x-api-key header is required.",
        )


@router.post(
    "/generate",
    response_model=GenerateMarketingResponse,
    dependencies=[Depends(require_api_key)],
)
async def generate_marketing_posts(
    payload: GenerateMarketingRequest,
    settings: Settings = Depends(get_settings),
) -> GenerateMarketingResponse:
    try:
        return await process_generation_cycle(payload, settings)
    except LLMConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except LLMGenerationError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc


class TriggerSelectionRequest(BaseModel):
    force: bool = False


@router.post("/trigger")
async def trigger_ecommerce_selection(
    payload: TriggerSelectionRequest,
    settings: Settings = Depends(get_settings),
) -> dict:
    target = f"{settings.ecommerce_api_url}/api/marketing/run-now"
    try:
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                target,
                headers={"x-api-key": settings.karobar_api_key},
                json={"force": payload.force},
            )
            data = response.json() if response.content else {}
            if response.status_code >= 400:
                detail = data.get("error") or data.get("detail") or f"E-commerce returned HTTP {response.status_code}"
                raise HTTPException(status_code=response.status_code, detail=detail)
            return data
    except httpx.HTTPError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not reach E-Commerce backend at {settings.ecommerce_api_url}: {exc}",
        ) from exc
