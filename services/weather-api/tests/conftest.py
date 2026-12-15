"""Fixtures: a small trained cloud model and a fake internet (no real network in tests)."""

from __future__ import annotations

import json
from dataclasses import replace
from datetime import UTC, date, datetime

import httpx
import numpy as np
import pandas as pd
import pytest
from weather_dataset.dataset import build_dataset
from weather_logger.http import HttpClient
from weather_logger.models import Location
from weather_logger.sources.open_meteo import FORECAST_MODELS
from weather_model.artifact import CloudModel
from weather_model.config import SplitConfig, TrainConfig
from weather_model.train import train_and_evaluate

from weather_api.cloud import CloudPredictor
from weather_api.config import Settings
from weather_api.providers import LiveFetcher

ISLAMABAD = (33.68, 73.05)
#: A fixed "now": 2026-12-05 10:00 UTC = 15:00 in Islamabad, so "tonight" is Dec 5.
NOW = datetime(2026, 12, 5, 10, 0, tzinfo=UTC)
NIGHT = date(2026, 12, 5)


def _synthetic_dataset(seed: int = 0) -> pd.DataFrame:
    """Two sites, four noisy models of a hidden sky, ERA5-like labels = the hidden sky."""
    rng = np.random.default_rng(seed)
    times = pd.date_range("2024-06-01", "2025-11-30 23:00", freq="h", tz="UTC")
    sites = [Location("islamabad", "Islamabad", *ISLAMABAD, ("pakistan",)),
             Location("paranal", "Paranal", -24.63, -70.40, ("global", "south_america"))]
    forecasts, labels = [], []
    for site in sites:
        z = {k: pd.Series(rng.normal(size=len(times))).ewm(alpha=0.08).mean().to_numpy() * 4
             for k in ("low", "mid", "high")}
        pct = {k: 100 / (1 + np.exp(-(2 * v - 1))) for k, v in z.items()}
        labels.append(pd.DataFrame({
            "site_id": site.id, "time": times, "provider": "era5", "model": "era5",
            "cloud_cover": np.maximum.reduce(list(pct.values())),
            **{f"cloud_cover_{k}": v for k, v in pct.items()}}))
        for m, noise in zip(FORECAST_MODELS, (0.4, 0.8, 0.7, 1.0), strict=True):
            noisy = {k: 100 / (1 + np.exp(-(2 * (v + rng.normal(0, noise, len(times))) - 1)))
                     for k, v in z.items()}
            forecasts.append(pd.DataFrame({
                "site_id": site.id, "time": times, "provider": "archive", "model": m,
                "elevation_m": 540.0, "cloud_cover": np.maximum.reduce(list(noisy.values())),
                **{f"cloud_cover_{k}": v for k, v in noisy.items()},
                "relative_humidity_2m": 60.0, "temperature_2m": 8.0, "dew_point_2m": 1.0,
                "wind_speed_10m": 5.0}))
    return build_dataset(pd.concat(forecasts), pd.concat(labels), sites)


@pytest.fixture(scope="session")
def model(tmp_path_factory) -> CloudModel:
    config = replace(TrainConfig(), max_boost_rounds=150, early_stopping_rounds=15,
                     split=SplitConfig(val_start=date(2025, 3, 1), test_start=date(2025, 8, 1)))
    result = train_and_evaluate(_synthetic_dataset(), config, version="test-model",
                                ablation=False)
    path = tmp_path_factory.mktemp("models") / "test-model"
    result.model.save(path)
    return CloudModel.load(path)  # exactly what the server does


class FakeInternet:
    """Answers Open-Meteo forecast / air-quality and 7Timer like the real services do."""

    def __init__(self) -> None:
        self.calls: list[str] = []
        self.fail: set[str] = set()  # hosts to answer with HTTP 503

    def __call__(self, request: httpx.Request) -> httpx.Response:
        host = request.url.host
        self.calls.append(host)
        if host in self.fail:
            return httpx.Response(503, text="down")
        p = request.url.params
        if host == "www.7timer.info":
            return httpx.Response(200, headers={"content-type": "text/plain"}, text=json.dumps({
                "product": "astro", "init": "2026120500",
                "dataseries": [{"timepoint": h, "cloudcover": 2, "seeing": 6, "transparency": 3,
                                "rh2m": 5, "temp2m": 5} for h in range(3, 73, 3)]}))
        hours = pd.date_range(p["start_date"], f"{p['end_date']} 23:00", freq="h")
        hourly: dict = {"time": [t.strftime("%Y-%m-%dT%H:%M") for t in hours]}
        n = len(hours)
        clear_then_cloudy = np.where(np.arange(n) % 24 < 18, 5.0, 85.0)  # 18 clear h, then cloud
        if host == "air-quality-api.open-meteo.com":
            hourly |= {"aerosol_optical_depth": [0.35] * n, "dust": [40.0] * n,
                       "pm2_5": [60.0] * n, "pm10": [90.0] * n}
        else:
            for m in p["models"].split(","):
                hourly |= {
                    f"cloud_cover_{m}": clear_then_cloudy.tolist(),
                    f"cloud_cover_low_{m}": (clear_then_cloudy / 2).tolist(),
                    f"cloud_cover_mid_{m}": (clear_then_cloudy / 2).tolist(),
                    f"cloud_cover_high_{m}": [5.0] * n,
                    f"relative_humidity_2m_{m}": [55.0] * n,
                    f"temperature_2m_{m}": [6.0] * n,
                    f"dew_point_2m_{m}": [4.5] * n,
                    f"wind_speed_10m_{m}": [4.0] * n,
                }
        return httpx.Response(200, json={"elevation": 540.0, "hourly": hourly})


@pytest.fixture
def internet() -> FakeInternet:
    return FakeInternet()


@pytest.fixture
def fetcher(internet) -> LiveFetcher:
    http = HttpClient(transport=httpx.MockTransport(internet), max_retries=1,
                      sleep=lambda s: None)
    return LiveFetcher(http, cache_ttl_s=600)


@pytest.fixture
def settings() -> Settings:
    return Settings(model_path=None)


@pytest.fixture
def predictor(model) -> CloudPredictor:
    return CloudPredictor(model)
