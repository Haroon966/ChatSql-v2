#!/usr/bin/env python3
"""
Download the embedding model into the local HF cache (no API server required).

Uses the same env as the API: HF_TOKEN / HF_HOME from backend/.env

  cd backend && python scripts/prefetch_hf_embeddings.py
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

# Allow running before package is installed as a module
_BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

os.chdir(_BACKEND_ROOT)

from services.hf_env import configure_huggingface_env


def main() -> None:
    configure_huggingface_env()
    from langchain_huggingface import HuggingFaceEmbeddings

    model = os.environ.get("HF_EMBEDDING_MODEL", "sentence-transformers/all-MiniLM-L6-v2")
    print(f"Downloading / loading embedding model: {model} …")
    HuggingFaceEmbeddings(model_name=model)
    print("Done. Model is cached under HF_HOME / cache dirs.")


if __name__ == "__main__":
    main()
