"""Text completions for agent nodes: Anthropic or Groq (OpenAI-compatible API)."""

from __future__ import annotations

from typing import Any

from config import get_settings


def chat_completion_text(
    *,
    system: str | None,
    user: str,
    max_tokens: int,
    temperature: float | None = None,
) -> str:
    """Return assistant text, or empty string if no LLM is configured.

    temperature: optional sampling temperature. When None, Groq uses 0.2; Anthropic uses the API default.
    Pass 0 for deterministic structured outputs (e.g. JSON classification).
    """
    settings = get_settings()
    if settings.anthropic_api_key:
        import anthropic

        client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
        kwargs: dict[str, Any] = {
            "model": settings.vanna_model,
            "max_tokens": max_tokens,
            "messages": [{"role": "user", "content": user}],
        }
        if system:
            kwargs["system"] = system
        if temperature is not None:
            kwargs["temperature"] = temperature
        response = client.messages.create(**kwargs)
        return response.content[0].text

    if settings.groq_api_key.strip():
        from openai import OpenAI

        client = OpenAI(
            api_key=settings.groq_api_key.strip(),
            base_url="https://api.groq.com/openai/v1",
        )
        messages: list[dict[str, str]] = []
        if system:
            messages.append({"role": "system", "content": system})
        messages.append({"role": "user", "content": user})
        r = client.chat.completions.create(
            model=settings.groq_model,
            messages=messages,
            max_tokens=max_tokens,
            temperature=0.2 if temperature is None else temperature,
        )
        return (r.choices[0].message.content or "").strip()

    return ""


def has_any_llm() -> bool:
    s = get_settings()
    return bool(s.anthropic_api_key) or bool(s.groq_api_key.strip())
