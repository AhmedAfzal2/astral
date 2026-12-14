from datetime import timedelta

import numpy as np
import pytest
from fastapi.testclient import TestClient
from weather_dataset.dataset import build_features
from weather_logger.models import Location

import weather_api.app as app_module
from tests.conftest import ISLAMABAD, NIGHT, NOW
from weather_api.app import create_app
from weather_api.cloud import CloudPredictor
from weather_api.service import build_forecast


@pytest.fixture(autouse=True)
def fixed_now(monkeypatch):
    class FrozenDatetime(app_module.datetime):
        @classmethod
        def now(cls, tz=None):
            return NOW

    monkeypatch.setattr(app_module, "datetime", FrozenDatetime)


@pytest.fixture
def client(settings, fetcher, predictor):
    return TestClient(create_app(settings, fetcher=fetcher, predictor=predictor))


def get(client, **params):
    return client.get("/v1/forecast", params={"lat": ISLAMABAD[0], "lon": ISLAMABAD[1], **params})


def test_health_reports_model(client):
    body = client.get("/health").json()
    assert body == {"status": "ok", "api_version": "1", "model_method": "model",
                    "model_version": "test-model", "place_search": "free"}


def test_forecast_shape_and_invariants(client):
    r = get(client)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["night"] == NIGHT.isoformat() and body["model"]["method"] == "model"
    hours = body["hours"]
    assert len(hours) == 24
    for h in hours:
        sky = h["sky"]
        assert sky["clear"] + sky["thin_high"] + sky["blocked"] == pytest.approx(1, abs=1e-6)
        assert (h["quality"] is None) == (not h["dark"])  # only dark hours are rated
        if not h["dark"]:
            assert h["limiting_text"] is None
        assert set(h["inputs"]["cloud_cover_by_model"]) == {
            "ecmwf_ifs025", "gfs_seamless", "icon_seamless", "gem_seamless"}
    assert any(h["dark"] for h in hours) and not all(h["dark"] for h in hours)


def test_best_window_lies_in_dark_clear_hours(client):
    body = get(client).json()
    best = body["summary"]["best_window"]
    assert best is not None and best["hours"] == 3
    by_time = {h["time"]: h for h in body["hours"]}
    window = [h for t, h in by_time.items() if best["start"] <= t < best["end"]]
    assert len(window) == 3 and all(h["dark"] for h in window)
    # the fake forecast is clear for 18 h then cloudy: the window must be in the clear part
    assert all(h["inputs"]["cloud_cover_by_model"]["ecmwf_ifs025"] < 50 for h in window)
    assert body["summary"]["verdict"] in {"go", "maybe"}


def test_window_probability_only_where_whole_window_is_dark(client):
    hours = get(client).json()["hours"]
    for i, h in enumerate(hours):
        if h["p_window"] is not None:
            assert all(x["dark"] for x in hours[i:i + 3])


def test_live_inputs_and_credits(client):
    body = get(client).json()
    dark = next(h for h in body["hours"] if h["dark"])
    assert dark["inputs"]["aerosol_optical_depth"] == 0.35
    assert dark["inputs"]["seeing_arcsec"] == 1.75          # 7Timer code 6
    assert dark["limiting_factor"] in {"transparency", "moon", "dew", "seeing"}
    assert any("Open-Meteo" in c for c in body["credits"])
    assert all(s["ok"] for s in body["sources"])


def test_optional_source_failure_degrades_gracefully(client, internet):
    internet.fail.add("www.7timer.info")
    body = get(client).json()
    seven = next(s for s in body["sources"] if s["name"] == "seven_timer_astro")
    assert seven["ok"] is False
    assert all(h["inputs"]["seeing_arcsec"] is None for h in body["hours"])
    assert all(h["factors"]["seeing"] is None for h in body["hours"])


def test_forecast_provider_down_is_503(client, internet):
    internet.fail.add("api.open-meteo.com")
    r = get(client)
    assert r.status_code == 503 and "last saved forecast" in r.json()["detail"]


def test_second_request_is_served_from_cache(client, internet):
    get(client)
    n = len(internet.calls)
    get(client)
    assert len(internet.calls) == n


@pytest.mark.parametrize("params", [{"lat": 91}, {"lon": 200},
                                    {"night": (NIGHT + timedelta(days=5)).isoformat()},
                                    {"night": (NIGHT - timedelta(days=1)).isoformat()}])
def test_bad_requests_are_422(client, params):
    r = client.get("/v1/forecast", params={"lat": ISLAMABAD[0], "lon": ISLAMABAD[1], **params})
    assert r.status_code == 422


def test_rules_fallback_without_model(settings, fetcher):
    client = TestClient(create_app(settings, fetcher=fetcher, predictor=CloudPredictor(None)))
    body = get(client).json()
    assert body["model"]["method"] == "rules"
    assert body["summary"]["best_window"] is not None
    assert client.get("/health").json()["model_method"] == "rules"


def test_broken_model_falls_back_instead_of_failing(model, fetcher):
    class Broken(CloudPredictor):
        pass

    broken = Broken(model)
    broken.model = type("M", (), {"predict": lambda self, t: 1 / 0, "version": "x",
                                  "window_hours": 3})()
    body = build_forecast(*ISLAMABAD, NIGHT, fetcher, broken, now=NOW)
    assert body.model.method == "rules"


def test_serving_features_match_training_features(model, fetcher):
    """The API's inputs are built by the training code: same columns, same values."""
    live = fetcher.fetch(*ISLAMABAD, NIGHT, NIGHT + timedelta(days=1))
    result = CloudPredictor(model).predict(live.forecast, *ISLAMABAD)
    site = Location("request", "request", *ISLAMABAD)
    features = build_features(live.forecast.assign(site_id="request"), [site])
    direct = model.predict(features.sort_values("time").reset_index(drop=True))
    np.testing.assert_allclose(result.probs.to_numpy(), direct.to_numpy())
    assert set(model.hourly_features) <= set(result.features.reset_index().columns) | {
        "obstructing__mean"}


def test_openapi_schema_is_published(client):
    schema = client.get("/openapi.json").json()
    assert "/v1/forecast" in schema["paths"]
    assert "Forecast" in schema["components"]["schemas"]
