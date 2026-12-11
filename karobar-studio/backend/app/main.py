from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.database.connection import init_db
from app.routes import dashboard, marketing, posts


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings = get_settings()
    init_db(settings.database_path)
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title="Karobar Studio — AI Marketing Platform",
        version="1.0.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(marketing.router)
    application.include_router(posts.router)
    application.include_router(dashboard.router)
    return application


app = create_app()
