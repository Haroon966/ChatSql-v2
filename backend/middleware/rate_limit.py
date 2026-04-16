import time
from collections import defaultdict

from fastapi import Depends, HTTPException, Request

from db.models import User
from middleware.auth import get_current_user

_call_counts: dict[str, list[float]] = defaultdict(list)


def rate_limit(max_calls: int, window_seconds: int):
    async def dependency(
        request: Request,
        current_user: User = Depends(get_current_user),
    ):
        key = f"user:{current_user.id}:{request.url.path}"
        now = time.time()
        window_start = now - window_seconds
        _call_counts[key] = [t for t in _call_counts[key] if t > window_start]

        if len(_call_counts[key]) >= max_calls:
            raise HTTPException(
                status_code=429,
                detail={
                    "error": "Too many requests. Please wait before trying again.",
                    "code": "RATE_LIMITED",
                },
            )

        _call_counts[key].append(now)

    return dependency


def rate_limit_login(max_calls: int, window_seconds: int):
    async def dependency(request: Request):
        client_ip = request.client.host if request.client else "unknown"
        key = f"ip:{client_ip}:/auth/login"
        now = time.time()
        window_start = now - window_seconds
        _call_counts[key] = [t for t in _call_counts[key] if t > window_start]

        if len(_call_counts[key]) >= max_calls:
            raise HTTPException(
                status_code=429,
                detail={"error": "Too many login attempts. Please wait.", "code": "RATE_LIMITED"},
            )

        _call_counts[key].append(now)

    return dependency
