from datetime import UTC, datetime
from pathlib import Path

import httpx

from tests.conftest import json_response
from weather_logger.config import SiteConfig, load_locations
from weather_logger.runner import run_once
from weather_logger.sources import build_sources
from weather_logger.storage import LocalJsonlStore, read_batch

FIXED_NOW = datetime(2026, 11, 28, 6, 15, 0, tzinfo=UTC)


def test_one_failing_location_does_not_stop_the_run(make_http, settings, locations):
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.params["lat"] == "35.03":  # Deosai fails
            return httpx.Response(500)
        return json_response({"init": "2026112800", "dataseries": []})

    store = LocalJsonlStore(settings.data_dir)
    with make_http(handler) as http:
        sources = build_sources(["seven_timer_astro", "meteoblue"], http, settings)
        summary = run_once(sources, SiteConfig(locations), store, clock=lambda: FIXED_NOW)

    s7 = summary.sources["seven_timer_astro"]
    assert (s7.ok, s7.error) == (1, 1)
    assert summary.sources["meteoblue"].skipped_reason  # no key in test settings

    rows = read_batch(Path(s7.output))
    assert [r["status"] for r in rows] == ["ok", "error"]
    assert rows[0]["run_id"] == "20261128T061500Z"
    assert rows[0]["payload"]["init"] == "2026112800"
    assert rows[1]["http_status"] == 500


def test_partitioned_path(settings):
    path = LocalJsonlStore(settings.data_dir).path_for("20261128T061500Z", "seven_timer_astro")
    assert path.parts[-4:] == (
        "raw",
        "source=seven_timer_astro",
        "date=2026-11-28",
        "run=20261128T061500Z.jsonl.gz",
    )


def test_dry_run_writes_nothing(make_http, settings, locations):
    with make_http(lambda r: json_response({})) as http:
        sources = build_sources(["open_meteo_forecast"], http, settings)
        summary = run_once(sources, SiteConfig(locations), store=None)
    assert summary.total_ok == 2
    assert not settings.data_dir.exists()


def test_bundled_locations_load():
    locs = load_locations(None)
    assert len(locs) >= 10
    assert {"islamabad", "deosai", "lahore"} <= {loc.id for loc in locs}