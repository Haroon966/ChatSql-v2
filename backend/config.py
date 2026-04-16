import re
from functools import lru_cache

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_SCHEMA_NAME = re.compile(r"^[a-zA-Z_][a-zA-Z0-9_]*$")


class Settings(BaseSettings):
    database_url: str
    # When set: NL→SQL (Vanna), /schema, SQL execution, report runs. When unset, uses database_url.
    # database_url alone is always used for users, JWT lookup, query history, and report CRUD metadata.
    data_database_url: str = ""

    # When set: Vanna LangChain pgvector tables (embeddings) live here; must be Postgres with pgvector.
    # When unset: same as effective_data_database_url(). Use this when DATA_DATABASE_URL is a remote
    # server without the vector extension (e.g. point at docker compose postgres://postgres:5432/chatsql).
    vanna_vector_database_url: str = Field(
        default="",
        validation_alias=AliasChoices("VANNA_VECTOR_DATABASE_URL"),
    )
    # Where Vanna stores embeddings (default chromadb = no pgvector on Postgres required).
    # auto = try Postgres+pgvector first, then Chroma if extension missing / lazy init fails.
    # pgvector = require Postgres with CREATE EXTENSION vector only.
    vanna_vector_backend: str = Field(
        default="chromadb",
        validation_alias=AliasChoices("VANNA_VECTOR_BACKEND"),
    )
    # Persistent directory for ChromaDB when backend is chromadb or auto falls back (default: ~/.cache/chatsql/vanna_chroma).
    vanna_chroma_path: str = Field(
        default="",
        validation_alias=AliasChoices("VANNA_CHROMA_PATH"),
    )

    # Comma-separated Postgres schemas for /schema map and samples (default: public only).
    schema_introspection_schemas: str = "public"

    anthropic_api_key: str = ""
    vanna_model: str = "claude-sonnet-4-20250514"

    # Groq (OpenAI-compatible): used when Anthropic is unset — Vanna SQL + agent text steps.
    groq_api_key: str = ""
    groq_model: str = "llama-3.3-70b-versatile"

    # Hugging Face (Vanna pgvector embeddings only — not used for SQL text).
    hf_token: str = Field(
        default="",
        validation_alias=AliasChoices("HF_TOKEN", "HUGGINGFACE_HUB_TOKEN"),
    )
    hf_cache_dir: str = Field(
        default="",
        validation_alias=AliasChoices("HF_HOME", "HF_CACHE_DIR"),
    )
    hf_hub_offline: bool = Field(default=False, validation_alias="HF_HUB_OFFLINE")
    # Must match Vanna pgvector default unless you train with another model.
    hf_embedding_model: str = Field(
        default="all-MiniLM-L6-v2",
        validation_alias="HF_EMBEDDING_MODEL",
    )
    # JSON array of {"question":"...","sql":"..."}. Empty = bundled file under backend/data/.
    vanna_training_pairs_path: str = Field(
        default="",
        validation_alias="VANNA_TRAINING_PAIRS_PATH",
    )
    # Tables kept from Vanna DDL retrieval for SQL generation (1–50).
    vanna_relevant_tables_max: int = Field(
        default=5,
        ge=1,
        le=50,
        validation_alias="VANNA_RELEVANT_TABLES_MAX",
    )
    # If true, run DDL+Q&A training on every API startup (use after schema/migration changes).
    vanna_force_startup_train: bool = Field(
        default=False,
        validation_alias="VANNA_FORCE_STARTUP_TRAIN",
    )

    jwt_secret: str
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60 * 8

    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_host: str = "http://localhost:3001"

    cors_origins: str = Field(default="http://localhost:3000")
    environment: str = "development"

    # LangGraph max steps per query (each generate/validate/execute cycle uses multiple steps).
    agent_recursion_limit: int = Field(
        default=500,
        ge=10,
        le=10_000,
        validation_alias="AGENT_RECURSION_LIMIT",
    )

    # Scheduled report runs (APScheduler inside the API process).
    report_scheduler_enabled: bool = Field(default=True, validation_alias="REPORT_SCHEDULER_ENABLED")
    report_scheduler_interval_seconds: int = Field(
        default=60,
        ge=15,
        le=3600,
        validation_alias="REPORT_SCHEDULER_INTERVAL_SECONDS",
    )
    report_schedule_webhook_url: str = Field(
        default="",
        validation_alias="REPORT_SCHEDULE_WEBHOOK_URL",
    )

    @field_validator("report_scheduler_enabled", mode="before")
    @classmethod
    def _coerce_report_scheduler_enabled(cls, v: object) -> bool:
        if v is None or v == "":
            return True
        if v is False:
            return False
        if v is True:
            return True
        if isinstance(v, str):
            s = v.strip().lower()
            if s in ("0", "false", "no", "off"):
                return False
            if s in ("1", "true", "yes", "on"):
                return True
        return bool(v)

    @field_validator("vanna_force_startup_train", mode="before")
    @classmethod
    def _coerce_vanna_force_startup_train(cls, v: object) -> bool:
        if v is None or v is False or v == "":
            return False
        if v is True:
            return True
        if isinstance(v, str):
            return v.strip().lower() in ("1", "true", "yes", "on")
        return bool(v)

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    def cors_origins_list(self) -> list[str]:
        return [part.strip() for part in self.cors_origins.split(",") if part.strip()]

    def effective_data_database_url(self) -> str:
        u = self.data_database_url.strip()
        return u if u else self.database_url

    def effective_vanna_vector_database_url(self) -> str:
        u = self.vanna_vector_database_url.strip()
        return u if u else self.effective_data_database_url()

    def schema_introspection_list(self) -> list[str]:
        out: list[str] = []
        for part in self.schema_introspection_schemas.split(","):
            s = part.strip()
            if s and _SCHEMA_NAME.match(s):
                out.append(s)
        return out or ["public"]


@lru_cache
def get_settings() -> Settings:
    return Settings()
