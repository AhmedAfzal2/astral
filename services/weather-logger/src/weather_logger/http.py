"""A thin HTTP wrapper: timeouts, retries with exponential backoff, a polite User-Agent."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable
from typing import Any

import httpx

from weather_logger import __version__

log = logging.getLogger(__name__)

RETRYABLE_STATUS = frozenset({429, 500, 502, 503, 504})
USER_AGENT = f"astral-weather-logger/{__version__} (NUST SEECS final year project)"


class FetchError(Exception):
    def __init__(self, message: str, http_status: int | None = None) -> None:
        super().__init__(message)
        self.http_status = http_status


class HttpClient:
    def __init__(
        self,
        timeout_s: float = 20.0,
        max_retries: int = 3,
        backoff_base_s: float = 1.0,
        transport: httpx.BaseTransport | None = None,
        sleep: Callable[[float], None] = time.sleep,
    ) -> None:
        self._client = httpx.Client(
            timeout=timeout_s,
            headers={"User-Agent": USER_AGENT, "Accept": "application/json"},
            follow_redirects=True,
            transport=transport,
        )
        self._max_retries = max_retries
        self._backoff_base_s = backoff_base_s
        self._sleep = sleep

    def get(self, url: str, params: dict[str, Any]) -> httpx.Response:
        """GET with retries on network errors and retryable status codes.

        Raises FetchError once retries are exhausted or on a non-retryable HTTP error.
        """
        last_error: FetchError | None = None
        for attempt in range(1, self._max_retries + 1):
            try:
                response = self._client.get(url, params=params)
            except httpx.TransportError as exc:  # DNS, connect, read timeouts...
                last_error = FetchError(f"{type(exc).__name__}: {exc}")
            else:
                if response.status_code < 400:
                    return response
                body = response.text[:300].replace("\n", " ")
                last_error = FetchError(
                    f"HTTP {response.status_code}: {body}", http_status=response.status_code
                )
                if response.status_code not in RETRYABLE_STATUS:
                    raise last_error

            if attempt < self._max_retries:
                delay = self._backoff_base_s * 2 ** (attempt - 1)
                log.warning("Attempt %d/%d failed (%s); retrying in %.1fs",
                            attempt, self._max_retries, last_error, delay)
                self._sleep(delay)

        assert last_error is not None
        raise last_error

    def close(self) -> None:
        self._client.close()

    def __enter__(self) -> HttpClient:
        return self

    def __exit__(self, *exc_info: object) -> None:
        self.close()
