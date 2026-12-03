import json
from dataclasses import replace

import httpx
import pytest

from tests.conftest import json_response
from weather_logger.cli import build_parser, main
from weather_logger.config import ConfigError, SiteConfig, load_site_config
from weather_logger.models import Location
from weather_logger.runner import run_once
from weather_logger.sources import build_sources

PK = Location(id="islamabad", name="Islamabad", lat=33.68, lon=73.05, tags=("pakistan",))
GLOBAL = Location(id="paranal", name="Paranal", lat=-24.63, lon=-70.40, tags=("global",))


def test_filtered_source_only_fetches_matching_sites(make_http, settings):
    settings = replace(settings, meteoblue_api_key="KEY")
    sites = SiteConfig([PK, GLOBAL], {"meteoblue": frozenset({"pakistan"})})
    requested = []

    def handler(request: httpx.Request) -> httpx.Response:
        requested.append((request.url.host, request.url.params["lat"]))
        return json_response({})

    with make_http(handler) as http:
        sources = build_sources(["meteoblue", "seven_timer_astro"], http, settings)
        summary = run_once(sources, sites, store=None)

    assert summary.sources["meteoblue"].ok == 1  # Pakistan only
    assert summary.sources["seven_timer_astro"].ok == 2  # unfiltered: both sites
    assert ("my.meteoblue.com", "-24.63") not in requested


def test_source_with_no_matching_sites_is_skipped(make_http, settings):
    settings = replace(settings, meteoblue_api_key="KEY")
    sites = SiteConfig([GLOBAL], {"meteoblue": frozenset({"pakistan"})})
    with make_http(lambda r: json_response({})) as http:
        summary = run_once(build_sources(["meteoblue"], http, settings), sites, store=None)
    assert summary.sources["meteoblue"].skipped_reason


def test_bundled_config_is_valid_and_global():
    sites = load_site_config(None)
    tags = {t for loc in sites.locations for t in loc.tags}
    assert {"pakistan", "global"} <= tags
    assert len(sites.locations) >= 35
    assert any(loc.lat < 0 for loc in sites.locations)  # southern hemisphere covered
    assert all(loc.tags for loc in sites.locations)
    assert {loc.id for loc in sites.locations_for("meteoblue")} == {
        loc.id for loc in sites.locations if "pakistan" in loc.tags
    }


def test_filter_matching_nothing_is_a_config_error(tmp_path):
    f = tmp_path / "locs.json"
    f.write_text(json.dumps({
        "source_filters": {"meteoblue": {"include_tags": ["mars"]}},
        "locations": [{"id": "a", "lat": 1, "lon": 2, "tags": ["earth"]}],
    }))
    with pytest.raises(ConfigError):
        load_site_config(f)


def test_verbose_flag_works_before_and_after_subcommand():
    p = build_parser()
    assert p.parse_args(["-v", "run"]).verbose is True
    assert p.parse_args(["run", "-v"]).verbose is True
    assert getattr(p.parse_args(["run"]), "verbose", False) is False


def test_list_locations_by_tag(capsys):
    assert main(["list-locations", "--tags", "observatory"]) == 0
    out = capsys.readouterr().out
    assert "paranal" in out and "islamabad" not in out