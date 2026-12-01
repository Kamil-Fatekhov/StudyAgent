from contextlib import asynccontextmanager

from alembic.script import ScriptDirectory
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.errors import register_error_handlers
from app.api.routers import router
from app.config import BACKEND_DIR, Settings
from app.db.session import create_session_factory, create_sqlite_engine


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_environment()

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        application.state.migration_heads = set(
            ScriptDirectory(str(BACKEND_DIR / "alembic")).get_heads()
        )
        engine = create_sqlite_engine(settings.database_url)
        try:
            application.state.engine = engine
            application.state.session_factory = create_session_factory(engine)
            yield
        finally:
            engine.dispose()

    application = FastAPI(title="StudyAgent API", version="0.1.0", lifespan=lifespan)
    application.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin],
        allow_methods=["GET", "POST", "PATCH", "DELETE"],
        allow_headers=["Content-Type"],
    )
    register_error_handlers(application)
    application.include_router(router)
    return application


app = create_app()
