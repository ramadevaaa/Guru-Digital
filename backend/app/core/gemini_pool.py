"""Thread-safe 5-Key Gemini API Pool with Round-Robin, 429 Cooldown Failover, and Token Ledger.

Keys are loaded from GEMINI_API_KEY and GEMINI_API_KEY_2..GEMINI_API_KEY_5.
Keys are NEVER logged, printed, or returned in API responses (only 1-based slot numbers).
"""
from __future__ import annotations

import logging
import os
import threading
import time
from typing import Any, Callable, Optional, Tuple, TypeVar

from app.core.config import settings

logger = logging.getLogger(__name__)
T = TypeVar("T")

KEY_NAMES = (
    "GEMINI_API_KEY",
    "GEMINI_API_KEY_2",
    "GEMINI_API_KEY_3",
    "GEMINI_API_KEY_4",
    "GEMINI_API_KEY_5",
)
COOLDOWN_SECONDS = 65.0
RETRY_WAIT_S = 5.0


def _is_quota_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    text = str(exc).upper()
    return code == 429 or "RESOURCE_EXHAUSTED" in text or "QUOTA" in text


def _is_transient_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    text = str(exc).upper()
    return code in (500, 502, 503, 504) or "UNAVAILABLE" in text or "OVERLOADED" in text


class GeminiKeyPool:
    """Distributes requests across up to 5 free Gemini keys and skips keys in 429 cooldown."""

    def __init__(self, sleep_fn: Callable[[float], None] = time.sleep, time_fn: Callable[[], float] = time.monotonic):
        self._lock = threading.Lock()
        self._cursor = 0
        self._cooldown_until: dict[int, float] = {}
        self._clients: dict[str, Any] = {}
        self._sleep = sleep_fn
        self._now = time_fn

    def configured_slots(self) -> list[Tuple[int, str]]:
        """Returns list of (slot_number_1_based, key) deduplicated."""
        seen: set[str] = set()
        result: list[Tuple[int, str]] = []
        for idx, name in enumerate(KEY_NAMES, start=1):
            val = (os.environ.get(name) or getattr(settings, name, "") or "").strip()
            if val and val not in seen:
                seen.add(val)
                result.append((idx, val))
        return result

    def _make_client(self, api_key: str):
        from google import genai
        return genai.Client(api_key=api_key)

    def _get_client(self, api_key: str):
        with self._lock:
            client = self._clients.get(api_key)
            if client is None:
                client = self._make_client(api_key)
                self._clients[api_key] = client
            return client

    def _patient_call(self, call: Callable[[Any], T], client: Any) -> T:
        for wait in (2.0, 4.0):
            try:
                return call(client)
            except Exception as exc:
                if not _is_transient_error(exc):
                    raise
                self._sleep(wait)
        return call(client)

    def execute(self, call: Callable[[Any], T]) -> Tuple[T, int]:
        """Execute `call(client)` using round-robin healthy keys. Returns (result, key_slot)."""
        slots = self.configured_slots()
        if not slots:
            raise RuntimeError("Tidak ada GEMINI_API_KEY yang terkonfigurasi di backend/.env.")

        last_exc: Optional[Exception] = None
        for round_idx in range(2):
            if round_idx == 1:
                self._sleep(RETRY_WAIT_S)

            with self._lock:
                start = self._cursor % len(slots)
                self._cursor = (self._cursor + 1) % len(slots)

            ordered = [slots[(start + step) % len(slots)] for step in range(len(slots))]
            now = self._now()

            # Prefer keys not in cooldown; on round 2 allow trying all keys again.
            candidates = [s for s in ordered if round_idx == 1 or self._cooldown_until.get(s[0], 0.0) <= now]
            if not candidates:
                candidates = ordered

            for slot_num, key in candidates:
                client = self._get_client(key)
                try:
                    result = self._patient_call(call, client)
                    return result, slot_num
                except Exception as exc:
                    if not _is_quota_error(exc):
                        raise
                    last_exc = exc
                    if "limit: 0" in str(exc):
                        # Free-tier model has 0 quota across project; don't sleep-retry every key twice
                        raise
                    with self._lock:
                        self._cooldown_until[slot_num] = self._now() + COOLDOWN_SECONDS
                    logger.warning("Gemini key slot #%d hit 429 quota; cooling down %.0fs and failing over.", slot_num, COOLDOWN_SECONDS)
                    continue

        assert last_exc is not None
        raise last_exc

    def status_summary(self) -> dict:
        now = self._now()
        slots = self.configured_slots()
        return {
            "configured_keys": len(slots),
            "slots": [
                {
                    "slot": slot_num,
                    "status": "cooldown" if self._cooldown_until.get(slot_num, 0.0) > now else "ready",
                    "cooldown_remaining_s": max(0, int(self._cooldown_until.get(slot_num, 0.0) - now)),
                }
                for slot_num, _ in slots
            ],
            "models": {
                "lite": settings.AI_MODEL_LITE,
                "standard": settings.AI_MODEL_STANDARD,
                "embed": settings.AI_EMBED_MODEL,
                "embed_dim": settings.AI_EMBED_DIM,
                "image": settings.AI_IMAGE_MODEL,
            },
        }


gemini_pool = GeminiKeyPool()


def extract_token_usage(response: Any) -> Tuple[int, int]:
    """Safely extracts (prompt_tokens, output_tokens) from a google-genai response."""
    meta = getattr(response, "usage_metadata", None)
    if not meta:
        return 0, 0
    inp = getattr(meta, "prompt_token_count", 0) or 0
    out = getattr(meta, "candidates_token_count", 0) or 0
    return int(inp), int(out)
