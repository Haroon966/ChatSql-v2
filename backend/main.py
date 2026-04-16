import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from starlette.exceptions import HTTPException as StarletteHTTPException

from config import get_settings
from db.connection import get_app_db_connection, get_db_connection, init_db
from middleware.error_handlers import (
    http_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)
from middleware.security_headers import SecurityHeadersMiddleware
from routers import auth, query, reports, schema, training
from services.hf_env import configure_huggingface_env
from services.report_scheduler import run_due_scheduled_reports
from services.vanna_bootstrap import ensure_vanna_trained

logger = logging.getLogger(__name__)
settings = get_settings()


async def _report_scheduler_loop() -> None:
    settings = get_settings()
    interval = max(15, settings.report_scheduler_interval_seconds)
    while True:
        try:
            await asyncio.sleep(interval)
            await run_due_scheduled_reports()
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("scheduled report tick failed")


async def _vanna_startup_task() -> None:
    """Runs after the HTTP server is listening so Docker health checks do not see connection refused."""
    try:
        await ensure_vanna_trained()
    except asyncio.CancelledError:
        raise
    except Exception:
        logger.exception("Vanna startup training failed (NL→SQL may be degraded until you run vanna_setup.py)")


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_huggingface_env()
    await init_db()
    logger.info("Database initialized")
    vanna_task = asyncio.create_task(_vanna_startup_task())
    sched_settings = get_settings()
    report_task: asyncio.Task | None = None
    if sched_settings.report_scheduler_enabled:
        report_task = asyncio.create_task(_report_scheduler_loop())
        logger.info(
            "Report scheduler started (interval=%ss)",
            sched_settings.report_scheduler_interval_seconds,
        )
    try:
        yield
    finally:
        if report_task is not None:
            report_task.cancel()
            with suppress(asyncio.CancelledError):
                await report_task
        vanna_task.cancel()
        with suppress(asyncio.CancelledError):
            await vanna_task


app = FastAPI(
    title="ChatSQL API",
    version="1.0.0",
    docs_url="/docs" if settings.environment == "development" else None,
    redoc_url=None,
    lifespan=lifespan,
)

app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list(),
    allow_credentials=True,
    allow_methods=["GET", "POST", "DELETE", "PATCH", "OPTIONS"],
    allow_headers=["*"],
)

app.add_exception_handler(StarletteHTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(Exception, unhandled_exception_handler)

app.include_router(auth.router, prefix="/auth", tags=["auth"])
app.include_router(query.router, prefix="/query", tags=["query"])
app.include_router(training.router)
app.include_router(schema.router, prefix="/schema", tags=["schema"])
app.include_router(reports.router, prefix="/reports", tags=["reports"])


@app.get("/health")
async def health():
    """Liveness + database connectivity. Returns 503 when the app database is unreachable."""
    db_ok = False
    try:
        async with asyncio.timeout(3.0):
            async with get_app_db_connection() as conn:
                await conn.execute(text("SELECT 1"))
            db_ok = True
    except TimeoutError:
        logger.warning("health check: app database ping timed out")
    except Exception:
        logger.warning("health check: app database ping failed", exc_info=True)

    if not db_ok:
        return JSONResponse(
            status_code=503,
            content={
                "status": "unavailable",
                "database": False,
                "version": "1.0.0",
                "error": "Database unavailable",
                "code": "SERVICE_UNAVAILABLE",
            },
        )

    body: dict = {"status": "ok", "database": True, "version": "1.0.0"}
    if settings.effective_data_database_url() != settings.database_url:
        data_ok = False
        try:
            async with asyncio.timeout(5.0):
                async with get_db_connection() as conn:
                    await conn.execute(text("SELECT 1"))
                data_ok = True
        except TimeoutError:
            logger.warning("health check: data database ping timed out")
        except Exception:
            logger.warning("health check: data database ping failed", exc_info=True)
        body["data_database"] = data_ok

    return body
