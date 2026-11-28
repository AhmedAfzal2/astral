"""The contract every forecast provider implements.

Adding a provider = one new subclass + one line in sources/__init__.py. Nothing else changes.
"""

from __future__ import annotations

import json
from abc import ABC, abstractmethod
from typing import Any, ClassVar

import httpx

from weather_logger.config import Settings
from weather_logger.http import HttpClient
from weather_logger.models import Location, SourceResponse

REDACTED = "***"


class ForecastSource(ABC):
    #: Stable identifier; used in file paths and records. Never rename once data exists.
    name: ClassVar[str]
    #: Query-parameter names that hold secrets and must never be stored.
    secret_params: ClassVar[frozenset[str]] = frozenset()

    def __init__(self, http: HttpClient, settings: Settings) -> None:
        self._http = http
        self._settings = settings

    def unavailable_reason(self) -> str | None:
        """Return why this source can't run (e.g. missing key), or None if it can."""
        return None

    @abstractmethod
    def build_request(self, location: Location) -> tuple[str, dict[str, Any]]:
        """Return (url, query params) for one location."""

    def parse(self, response: httpx.Response) -> Any:
        """Parse the body. Falls back to raw text so a bad body is still logged, not lost."""
        try:
            return json.loads(response.text)
        except json.JSONDecodeError:
            return {"_raw_text": response.text}

    def fetch(self, location: Location) -> SourceResponse:
        url, params = self.build_request(location)
        response = self._http.get(url, params)
        return SourceResponse(
            url=url,
            params=self._redact(params),
            http_status=response.status_code,
            payload=self.parse(response),
        )

    def _redact(self, params: dict[str, Any]) -> dict[str, Any]:
        return {k: (REDACTED if k in self.secret_params else v) for k, v in params.items()}
