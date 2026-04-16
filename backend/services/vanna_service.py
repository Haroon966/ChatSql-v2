from __future__ import annotations

import logging
import threading
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from config import get_settings
from services.hf_env import configure_huggingface_env

logger = logging.getLogger(__name__)

# Serialize all access: concurrent get_vanna() from asyncio.to_thread + request handlers can otherwise
# build two Vanna instances (two full embedding loads). A single shared HuggingFaceEmbeddings is passed
# into Vanna so PG_VectorStore / ChromaDB_VectorStore does not construct its own per instance.
_vanna_lock = threading.Lock()
_vanna_singleton = None
_shared_embeddings = None


def _sync_database_url(database_url: str) -> str:
    return database_url.replace("postgresql+asyncpg://", "postgresql://")


def _pg_connect_kwargs(database_url: str) -> dict:
    u = urlparse(_sync_database_url(database_url))
    return {
        "host": u.hostname or "localhost",
        "port": u.port or 5432,
        "dbname": (u.path or "").lstrip("/") or "postgres",
        "user": unquote(u.username or "postgres"),
        "password": unquote(u.password or ""),
    }


def _exception_chain_text(exc: BaseException) -> str:
    """Collect __cause__ / __context__ text (SQLAlchemy often wraps psycopg2)."""
    parts: list[str] = []
    cur: BaseException | None = exc
    seen: set[int] = set()
    while cur is not None and id(cur) not in seen:
        seen.add(id(cur))
        parts.append(f"{type(cur).__name__}: {cur}")
        cur = cur.__cause__ or cur.__context__
    return "\n".join(parts).lower()


def _is_pgvector_missing_error(exc: BaseException) -> bool:
    """True when Postgres lacks the pgvector extension (common on stock apt postgresql-16)."""
    raw = _exception_chain_text(exc)
    if "featurenotsupported" in raw and "vector" in raw:
        return True
    if 'extension "vector" is not available' in raw:
        return True
    if "could not open extension control file" in raw and "vector" in raw:
        return True
    if "failed to create vector extension" in raw:
        return True
    return False


def _probe_pgvector_store(vn: Any) -> None:
    """LangChain PGVector often lazy-connects; force first touch before we cache the singleton."""
    vn.get_related_ddl("__vanna_pgvector_probe__")


def _resolve_chroma_path(settings: Any) -> Path:
    raw = (settings.vanna_chroma_path or "").strip()
    if raw:
        return Path(raw).expanduser().resolve()
    return (Path.home() / ".cache" / "chatsql" / "vanna_chroma").resolve()


class _LangChainChromaEmbedding:
    """
    Chroma 0.4.16+ validates embedding callables: __call__(self, input: Documents) -> Embeddings.
    A plain lambda does not match; wrap LangChain HuggingFaceEmbeddings instead.
    """

    def __init__(self, lc_embeddings: Any) -> None:
        self._lc = lc_embeddings

    def __call__(self, input: list[str]) -> list[list[float]]:  # noqa: A001 — Chroma requires param name `input`
        return self._lc.embed_documents(list(input))


def _build_pgvector_vn(embeddings: Any, settings: Any) -> Any:
    from vanna.pgvector import PG_VectorStore

    data_url = settings.effective_data_database_url()
    vector_url = settings.effective_vanna_vector_database_url()
    vector_sync = _sync_database_url(vector_url)
    base_cfg = {"connection_string": vector_sync, "embedding_function": embeddings}
    if vector_url != data_url:
        logger.info(
            "Vanna pgvector store uses a separate DB (embeddings). SQL runs against the data database."
        )

    if settings.anthropic_api_key:
        from vanna.anthropic import Anthropic_Chat

        class ChatSQLVanna(PG_VectorStore, Anthropic_Chat):
            def __init__(self, config: dict):
                PG_VectorStore.__init__(self, config=config)
                Anthropic_Chat.__init__(self, config=config)

        config = {
            **base_cfg,
            "api_key": settings.anthropic_api_key,
            "model": settings.vanna_model,
        }
        return ChatSQLVanna(config=config), "Anthropic"

    if settings.groq_api_key.strip():
        from openai import OpenAI
        from vanna.openai import OpenAI_Chat

        class ChatSQLVanna(PG_VectorStore, OpenAI_Chat):
            def __init__(self, config: dict, openai_client):
                PG_VectorStore.__init__(self, config=config)
                OpenAI_Chat.__init__(self, client=openai_client, config=config)

        oa = OpenAI(
            api_key=settings.groq_api_key.strip(),
            base_url="https://api.groq.com/openai/v1",
        )
        config = {
            **base_cfg,
            "model": settings.groq_model,
            "temperature": 0.2,
        }
        return ChatSQLVanna(config=config, openai_client=oa), "Groq"

    raise RuntimeError("Set ANTHROPIC_API_KEY or GROQ_API_KEY for natural-language SQL (Vanna)")


def _build_chromadb_vn(embeddings: Any, settings: Any) -> Any:
    from vanna.chromadb import ChromaDB_VectorStore

    chroma_dir = _resolve_chroma_path(settings)
    chroma_dir.mkdir(parents=True, exist_ok=True)
    base_cfg = {
        "path": str(chroma_dir),
        "embedding_function": _LangChainChromaEmbedding(embeddings),
        "client": "persistent",
    }

    if settings.anthropic_api_key:
        from vanna.anthropic import Anthropic_Chat

        class ChatSQLVanna(ChromaDB_VectorStore, Anthropic_Chat):
            def __init__(self, config: dict):
                ChromaDB_VectorStore.__init__(self, config=config)
                Anthropic_Chat.__init__(self, config=config)

        config = {
            **base_cfg,
            "api_key": settings.anthropic_api_key,
            "model": settings.vanna_model,
        }
        return ChatSQLVanna(config=config), "Anthropic"

    if settings.groq_api_key.strip():
        from openai import OpenAI
        from vanna.openai import OpenAI_Chat

        class ChatSQLVanna(ChromaDB_VectorStore, OpenAI_Chat):
            def __init__(self, config: dict, openai_client):
                ChromaDB_VectorStore.__init__(self, config=config)
                OpenAI_Chat.__init__(self, client=openai_client, config=config)

        oa = OpenAI(
            api_key=settings.groq_api_key.strip(),
            base_url="https://api.groq.com/openai/v1",
        )
        config = {
            **base_cfg,
            "model": settings.groq_model,
            "temperature": 0.2,
        }
        return ChatSQLVanna(config=config, openai_client=oa), "Groq"

    raise RuntimeError("Set ANTHROPIC_API_KEY or GROQ_API_KEY for natural-language SQL (Vanna)")


def get_vanna():
    """
    Lazily import Vanna + integrations so importing the LangGraph module graph
    does not require heavyweight optional dependencies at import time.
    """
    global _vanna_singleton, _shared_embeddings
    with _vanna_lock:
        if _vanna_singleton is not None:
            return _vanna_singleton
        configure_huggingface_env()
        from langchain_huggingface import HuggingFaceEmbeddings

        settings = get_settings()
        backend_pref = (settings.vanna_vector_backend or "auto").strip().lower()
        if backend_pref not in ("auto", "pgvector", "chromadb"):
            backend_pref = "auto"

        if _shared_embeddings is None:
            logger.info("Loading embedding model %s (one-time, shared by Vanna)", settings.hf_embedding_model)
            _shared_embeddings = HuggingFaceEmbeddings(model_name=settings.hf_embedding_model)

        data_url = settings.effective_data_database_url()
        vector_sync = _sync_database_url(settings.effective_vanna_vector_database_url())

        vn: Any
        llm_backend: str
        store_label: str

        if backend_pref == "chromadb":
            vn, llm_backend = _build_chromadb_vn(_shared_embeddings, settings)
            store_label = f"ChromaDB@{_resolve_chroma_path(settings)}"
        elif backend_pref == "pgvector":
            vn, llm_backend = _build_pgvector_vn(_shared_embeddings, settings)
            store_label = f"PGVector@{urlparse(vector_sync).hostname or vector_sync}"
        else:
            try:
                vn, llm_backend = _build_pgvector_vn(_shared_embeddings, settings)
                store_label = f"PGVector@{urlparse(vector_sync).hostname or vector_sync}"
                try:
                    _probe_pgvector_store(vn)
                except Exception as probe_exc:
                    if not _is_pgvector_missing_error(probe_exc):
                        raise
                    logger.warning(
                        "Postgres lacks pgvector on first embeddings access (%s). "
                        "Falling back to on-disk ChromaDB at %s.",
                        probe_exc,
                        _resolve_chroma_path(settings),
                    )
                    vn, llm_backend = _build_chromadb_vn(_shared_embeddings, settings)
                    store_label = f"ChromaDB(fallback)@{_resolve_chroma_path(settings)}"
            except Exception as exc:
                if not _is_pgvector_missing_error(exc):
                    raise
                logger.warning(
                    "Postgres does not have pgvector (%s). Falling back to on-disk ChromaDB at %s. "
                    "Install postgresql-*-pgvector, use the docker image pgvector/pgvector, or set "
                    "VANNA_VECTOR_BACKEND=chromadb to skip Postgres embeddings explicitly.",
                    exc,
                    _resolve_chroma_path(settings),
                )
                vn, llm_backend = _build_chromadb_vn(_shared_embeddings, settings)
                store_label = f"ChromaDB(fallback)@{_resolve_chroma_path(settings)}"

        kwargs = _pg_connect_kwargs(data_url)
        vn.connect_to_postgres(**kwargs)
        logger.info(
            "Vanna initialized (%s + %s); run_sql=%s",
            llm_backend,
            store_label,
            urlparse(_sync_database_url(data_url)).hostname or data_url,
        )
        _vanna_singleton = vn
        return vn


def clear_vanna_cache() -> None:
    global _vanna_singleton, _shared_embeddings
    with _vanna_lock:
        _vanna_singleton = None
        _shared_embeddings = None
