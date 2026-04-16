"""
Prompts and helpers for assistant answers.

The chat UI renders answers as Markdown (GFM) and Mermaid fenced blocks (`language-mermaid`).
Keep this file in sync with `frontend/src/components/ChatMarkdown.tsx`.
"""

from __future__ import annotations

import re

# System prompt for summarizing SQL results into the user-facing answer.
FORMAT_RESPONSE_SYSTEM = (
    "Write a clear, concise answer to the user's question using ONLY facts supported by the "
    "result rows shown below. Quote specific numbers and labels from those rows; do not invent "
    "values, time ranges, or categories that are not present. If the sample is too small to "
    "support a full answer, say what you can and note the limitation briefly. "
    "Match the intent when helpful (e.g. for 'trend', emphasize change over time only if the "
    "data shows it). Do not mention SQL, databases, or that you saw a sample. "
    "Use GitHub-flavored Markdown when it helps (short lists, **bold** for key numbers). "
    "If the user asks for a diagram, flowchart, entity-relationship view, or visual graph of "
    "relationships, add a valid Mermaid diagram in a Markdown fenced code block labeled mermaid "
    "after a short prose summary. Prefer flowchart, graph, or erDiagram; keep it compact and "
    "ground labels in the column names and values you were given."
)

# Phrases that suggest the user expects a Mermaid diagram in the answer.
_DIAGRAM_PHRASES: tuple[str, ...] = (
    "flowchart",
    "diagram",
    "mermaid",
    "entity-relationship",
    "entity relationship",
    "er diagram",
    "relationship diagram",
    "relationship graph",
    "visualize",
    "visualise",
    "draw a",
    "draw an",
    "graph of",
    "graph between",
)


def question_suggests_diagram(question: str) -> bool:
    """True when the natural-language question likely expects a Mermaid diagram."""
    q = (question or "").strip().lower()
    if not q:
        return False
    return any(p in q for p in _DIAGRAM_PHRASES)


def format_response_extra_user_lines(*, question: str, intent: str) -> str:
    """
    Optional lines appended to the user payload for format_response.
    Reinforces Mermaid output when intent or wording indicates a diagram.
    """
    intent_n = (intent or "").strip().lower()
    if intent_n == "diagram" or question_suggests_diagram(question):
        return (
            "\nInstruction: The user asked for or implied a visual diagram. "
            "Include a fenced ```mermaid code block with valid Mermaid syntax after your brief text answer "
            "when the data or relationships support it."
        )
    return ""


def answer_preview_plain(text: str | None, *, max_len: int = 200) -> str:
    """
    Short plain-text preview for APIs (e.g. query history): strips fenced code blocks and extra whitespace.
    """
    if not text:
        return ""
    t = text.strip()
    t = re.sub(r"```[\s\S]*?```", " ", t)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= max_len:
        return t
    return t[: max_len - 1] + "…"
