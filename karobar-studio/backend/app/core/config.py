from dataclasses import dataclass
import os
from pathlib import Path
from dotenv import load_dotenv

BACKEND_ROOT = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_ROOT / ".env")

DEFAULT_KAROBAR_KEY = "neon-karobar-studio-key-2026"


@dataclass(frozen=True)
class Settings:
    port: int
    database_path: Path
    gemini_api_key: str
    gemini_model: str
    gemini_api_base_url: str
    karobar_api_key: str
    ecommerce_api_url: str
    cors_origins: list[str]

    def is_gemini_configured(self) -> bool:
        key = self.gemini_api_key.strip()
        if not key:
            return False
        lowered = key.lower()
        return "your_" not in lowered and "placeholder" not in lowered


def get_settings() -> Settings:
    raw_db = os.getenv("DATABASE_PATH", "./data/karobar_studio.db").strip()
    db_path = Path(raw_db)
    if not db_path.is_absolute():
        db_path = (BACKEND_ROOT / db_path).resolve()

    raw_origins = os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5175,http://127.0.0.1:5175",
    )
    cors_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

    return Settings(
        port=int(os.getenv("PORT", "8000")),
        database_path=db_path,
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip() or "gemini-3.5-flash-lite",
        gemini_api_base_url=(
            os.getenv("GEMINI_API_BASE_URL", "https://generativelanguage.googleapis.com")
            .strip()
            .rstrip("/")
        ),
        karobar_api_key=os.getenv("KAROBAR_API_KEY", DEFAULT_KAROBAR_KEY).strip() or DEFAULT_KAROBAR_KEY,
        ecommerce_api_url=os.getenv("ECOMMERCE_API_URL", "http://localhost:3001").strip().rstrip("/"),
        cors_origins=cors_origins,
    )
