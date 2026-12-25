"""Async Groq Chat Completions client with model fallback, retries, and safe JSON parsing.

Reads GROQ_API_KEY, GROQ_BASE_URL, and GROQ_MODELS from Settings. Never logs or
returns credentials.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
from typing import Any

import httpx

from app.config import Settings

logger = logging.getLogger(__name__)

_CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


def extract_json_object(raw_text: str) -> dict[str, Any] | None:
    """Safely extract the first JSON object from an LLM text response."""
    if not raw_text:
        return None
    cleaned = _CODE_FENCE_RE.sub("", raw_text.strip()).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        pass

    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start < 0 or end <= start:
        return None
    try:
        parsed = json.loads(cleaned[start : end + 1])
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        return None


class GroqClient:
    """Thin async wrapper around the Groq OpenAI-compatible Chat Completions endpoint."""

    def __init__(self, settings: Settings) -> None:
        self._api_key = settings.groq_api_key.strip()
        self._base_url = settings.groq_base_url.strip().rstrip("/") or "https://api.groq.com/openai/v1"
        self._models = settings.groq_model_list or ["llama-3.3-70b-versatile"]
        self._timeout = settings.groq_timeout_seconds

    @property
    def configured(self) -> bool:
        return bool(self._api_key)

    async def complete_json(
        self,
        *,
        system_prompt: str,
        user_prompt: str,
        temperature: float = 0.5,
        max_tokens: int = 3200,
        max_attempts_per_model: int = 2,
    ) -> tuple[dict[str, Any] | None, str | None]:
        """Request a structured JSON object across configured Groq models with retries.

        Returns (parsed_dict, model_used) or (None, None) if unavailable or invalid.
        """
        if not self.configured:
            return None, None

        url = f"{self._base_url}/chat/completions"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }

        async with httpx.AsyncClient(timeout=self._timeout) as client:
            for model in self._models:
                payload = {
                    "model": model,
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                    "response_format": {"type": "json_object"},
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_prompt},
                    ],
                }
                for attempt in range(max_attempts_per_model):
                    try:
                        resp = await client.post(url, headers=headers, json=payload)
                        if resp.status_code == 429:
                            # Immediately fail over to the next model instead of burning rate limit with retries
                            logger.warning("Groq model %s rate-limited (429); trying fallback.", model)
                            break
                        if resp.status_code >= 500:
                            await asyncio.sleep(0.5 * (2**attempt))
                            continue
                        if resp.status_code != 200:
                            logger.warning(
                                "Groq model %s returned HTTP %s", model, resp.status_code
                            )
                            break
                        data = resp.json()
                        choices = data.get("choices") or []
                        content = ""
                        if choices and isinstance(choices[0], dict):
                            msg = choices[0].get("message") or {}
                            content = str(msg.get("content") or "")
                        parsed = extract_json_object(content)
                        if parsed is not None:
                            return parsed, model
                    except (httpx.HTTPError, ValueError) as exc:
                        logger.warning(
                            "Groq request error on model %s (attempt %d): %s",
                            model,
                            attempt + 1,
                            type(exc).__name__,
                        )
                        if attempt + 1 < max_attempts_per_model:
                            await asyncio.sleep(0.4 * (2**attempt))
        return None, None
