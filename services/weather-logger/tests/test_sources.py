from dataclasses import replace

import httpx
import pytest

from tests.conftest import json_response
from weather_logger.config import ConfigError
from weather_logger.sources import REGISTRY, build_sources
from weather_logger.sources.base import REDACTED
from weather_logger.sources.meteoblue import Meteoblue
from weather_logger.sources.open_meteo import FORECAST_MODELS, OpenMeteoForecast
from weather_logger.sources.seven_timer import SevenTimerAstro


def test_open_meteo_requests_all_models_in_utc(make_http, settings, locations):
    seen = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen.update(dict(request.url.params))
        return json_response({"hourly": {}})

    with make_http(handler) as http:
        resp = OpenMeteoForecast(http, settings).fetch(locations[0])

    assert seen["models"] == ",".join(FORECAST_MODELS)
    assert seen["timezone"] == "UTC"
    assert "cloud_cover_high" in seen["hourly"]
    assert resp.payload == {"hourly": {}}


def test_invalid_json_is_kept_as_raw_text(make_http, settings, locations):
    with make_http(lambda r: httpx.Response(200, text="<html>oops</html>")) as http:
        resp = SevenTimerAstro(http, settings).fetch(locations[0])
    assert resp.payload == {"_raw_text": "<html>oops</html>"}


def test_meteoblue_skipped_without_key(make_http, settings):
    with make_http(lambda r: json_response({})) as http:
        assert Meteoblue(http, settings).unavailable_reason() is not None


def test_meteoblue_key_is_sent_but_never_stored(make_http, settings, locations):
    settings = replace(settings, meteoblue_api_key="SECRET123")
    sent = {}

    def handler(request):
        sent.update(dict(request.url.params))
        return json_response({"data_1h": {}})

    with make_http(handler) as http:
        resp = Meteoblue(http, settings).fetch(locations[0])

    assert sent["apikey"] == "SECRET123"
    assert resp.params["apikey"] == REDACTED
    assert "SECRET123" not in str(resp)


def test_build_sources_rejects_unknown(make_http, settings):
    with make_http(lambda r: json_response({})) as http, pytest.raises(ConfigError):
        build_sources(["nope"], http, settings)


def test_registry_names_are_unique_and_stable():
    assert set(REGISTRY) == {
        "open_meteo_forecast",
        "open_meteo_air_quality",
        "seven_timer_astro",
        "meteoblue",
    }
