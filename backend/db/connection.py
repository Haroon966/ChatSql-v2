import asyncio
import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from config import get_settings
from db.models import User, UserRole
from services.auth_service import hash_password

logger = logging.getLogger(__name__)

settings = get_settings()

_app_url = settings.database_url
_data_url = settings.effective_data_database_url()

async_engine = create_async_engine(
    _app_url,
    pool_pre_ping=True,
)

async_engine_data = (
    async_engine
    if _data_url == _app_url
    else create_async_engine(_data_url, pool_pre_ping=True)
)

if _data_url != _app_url:
    logger.info("Using separate DATA_DATABASE_URL for queries, schema, and Vanna")

AsyncSessionLocal = async_sessionmaker(
    bind=async_engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


def _run_alembic_upgrade() -> None:
    backend_dir = Path(__file__).resolve().parent.parent
    cfg = Config(str(backend_dir / "alembic.ini"))
    command.upgrade(cfg, "head")


async def init_db() -> None:
    get_settings()
    await asyncio.to_thread(_run_alembic_upgrade)

    async with AsyncSessionLocal() as session:
        result = await session.execute(select(User).where(User.email == "admin@chatsql.local"))
        if result.scalar_one_or_none() is None:
            admin = User(
                email="admin@chatsql.local",
                name="Admin User",
                hashed_password=hash_password("password"),
                role=UserRole.admin,
                is_active=True,
            )
            session.add(admin)
            await session.commit()
            logger.info("Seeded default admin user admin@chatsql.local / password")


@asynccontextmanager
async def get_db_session() -> AsyncIterator[AsyncSession]:
    async with AsyncSessionLocal() as session:
        yield session


@asynccontextmanager
async def get_db_connection():
    """Connection for analytics SQL: schema browser, LangGraph execute/validate, reports."""
    async with async_engine_data.connect() as connection:
        yield connection


@asynccontextmanager
async def get_app_db_connection():
    """Connection for app metadata (same DB as migrations / users). Used by /health."""
    async with async_engine.connect() as connection:
        yield connection
