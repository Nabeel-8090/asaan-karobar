from fastapi import APIRouter, Depends, Query

from app.core.config import Settings, get_settings
from app.models.post import get_dashboard_stats, list_cycles
from app.schemas.marketing import GenerationCycleResponse
from app.schemas.post import DashboardStatsResponse

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/health")
def health_check(settings: Settings = Depends(get_settings)) -> dict:
    return {
        "status": "ok",
        "service": "karobar-studio",
        "gemini_configured": settings.is_gemini_configured(),
        "gemini_model": settings.gemini_model,
    }


@router.get("/dashboard/stats", response_model=DashboardStatsResponse)
def dashboard_stats(settings: Settings = Depends(get_settings)) -> dict:
    return get_dashboard_stats(settings)


@router.get("/history", response_model=list[GenerationCycleResponse])
def generation_history(limit: int = Query(default=50, ge=1, le=200)) -> list[dict]:
    return list_cycles(limit=limit)
