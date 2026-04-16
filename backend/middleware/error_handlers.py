"""Consistent JSON error bodies for API clients (Phase 6)."""

from __future__ import annotations

import logging
from typing import Any

from fastapi import Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger(__name__)


def _normalize_http_detail(detail: Any) -> dict[str, Any]:
    if isinstance(detail, dict) and "error" in detail and "code" in detail:
        return {"error": str(detail["error"]), "code": str(detail["code"])}
    if isinstance(detail, dict):
        return {
            "error": str(detail.get("error", "Request failed")),
            "code": str(detail.get("code", "HTTP_ERROR")),
        }
    if isinstance(detail, str):
        return {"error": detail, "code": "HTTP_ERROR"}
    return {"error": "Request failed", "code": "HTTP_ERROR"}


async def http_exception_handler(_request: Request, exc: StarletteHTTPException) -> JSONResponse:
    body = _normalize_http_detail(exc.detail)
    return JSONResponse(status_code=exc.status_code, content=body)


async def validation_exception_handler(_request: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": "Validation failed",
            "code": "VALIDATION_ERROR",
            "details": exc.errors(),
        },
    )


async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.error("Unhandled exception on %s: %s", request.url, exc, exc_info=True)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"error": "Internal server error", "code": "INTERNAL_ERROR"},
    )
