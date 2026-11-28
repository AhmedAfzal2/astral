from __future__ import annotations

import json
from collections.abc import Callable
from pathlib import Path

import httpx
import pytest

from weather_logger.config import Settings
from weather_logger.http import HttpClient
from weather_logger.models import Location

Handler = Callable[[httpx.Request], httpx.Response]


@pytest.fixture
def settings(tmp_path: Path) -> Settings:
    return Settings(data_dir=tmp_path / "data", locations_file=None, meteoblue_api_key=None)


@pytest.fixture
def locations() -> list[Location]:
    return [
        Location(id="islamabad", name="Islamabad", lat=33.68, lon=73.05),
        Location(id="deosai", name="Deosai", lat=35.03, lon=75.45),
    ]


@pytest.fixture
def make_http() -> Callable[[Handler], HttpClient]:
    """Build an HttpClient whose network is replaced by `handler` (no real requests)."""

    def _make(handler: Handler, max_retries: int = 3) -> HttpClient:
        return HttpClient(
            max_retries=max_retries,
            transport=httpx.MockTransport(handler),
            sleep=lambda _s: None,  # don't actually wait during retries
        )

    return _make


def json_response(data: object, status: int = 200) -> httpx.Response:
    return httpx.Response(status, text=json.dumps(data))
