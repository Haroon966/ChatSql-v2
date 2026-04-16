"""Configure Hugging Face env before any sentence-transformers / hub imports."""

from __future__ import annotations

import logging
import os
from pathlib import Path

from config import get_settings

logger = logging.getLogger(__name__)
_configured = False


def configure_huggingface_env() -> None:
    """
    Apply HF token, cache directories, and optional offline mode from settings.

    Call before loading Vanna/pgvector (embeddings). Idempotent.
    """
    global _configured
    if _configured:
        return

    s = get_settings()
    token = s.hf_token.strip()
    if token:
        os.environ["HUGGINGFACE_HUB_TOKEN"] = token
        os.environ.setdefault("HF_TOKEN", token)
        logger.info("Hugging Face Hub token configured (authenticated downloads)")

    cache_root = s.hf_cache_dir.strip()
    if cache_root:
        root = Path(cache_root)
        hub = root / "hub"
        trans = root / "transformers"
        st = root / "sentence_transformers"
        for p in (root, hub, trans, st):
            p.mkdir(parents=True, exist_ok=True)
        os.environ["HF_HOME"] = str(root)
        os.environ["HUGGINGFACE_HUB_CACHE"] = str(hub)
        os.environ["TRANSFORMERS_CACHE"] = str(trans)
        os.environ["SENTENCE_TRANSFORMERS_HOME"] = str(st)
        logger.info("Hugging Face cache directory: %s", root)

    if s.hf_hub_offline:
        os.environ["HF_HUB_OFFLINE"] = "1"
        os.environ["TRANSFORMERS_OFFLINE"] = "1"
        logger.info("Hugging Face offline mode enabled (uses local cache only)")

    if not token:
        # Hub client warns on every request without a token; keep logs readable in Docker.
        logging.getLogger("huggingface_hub.utils._http").setLevel(logging.ERROR)
        logging.getLogger("huggingface_hub").setLevel(logging.WARNING)

    _configured = True


def reset_hf_env_config() -> None:
    """Test helper: allow re-reading env on next configure call."""
    global _configured
    _configured = False
