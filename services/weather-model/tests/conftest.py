"""Synthetic but realistic data: one hidden 'true sky' per site, four noisy weather models.

The ERA5-like label is the hidden truth itself, so a good model should clearly beat both
climatology and any single weather model. Built with the real weather_dataset code path
(common format -> build_dataset), so column names always match production.
"""

from __future__ import annotations

from dataclasses import replace
from datetime import date

import numpy as np
import pandas as pd
import pytest
from weather_dataset.dataset import build_dataset
from weather_logger.models import Location

from weather_model.config import SplitConfig, TrainConfig

SITES = [
    Location(id="islamabad", name="Islamabad", lat=33.68, lon=73.05,
             tags=("pakistan", "south_asia", "city")),
    Location(id="lahore", name="Lahore", lat=31.52, lon=74.36,
             tags=("pakistan", "south_asia", "city")),
    Location(id="paranal", name="Paranal", lat=-24.63, lon=-70.40,
             tags=("global", "south_america", "observatory")),
    Location(id="la_palma", name="La Palma", lat=28.76, lon=-17.89,
             tags=("global", "europe", "observatory")),
]
# model name -> (noise std, bias) on the hidden cloud signal. ECMWF is the best, like reality.
MODELS = {
    "ecmwf_ifs025": (0.5, 0.0),
    "gfs_seamless": (0.9, 0.4),
    "icon_seamless": (0.8, -0.3),
    "gem_seamless": (1.1, 0.2),
}
START, END = "2024-01-01", "2025-12-31 23:00"


def _ar1(rng: np.random.Generator, n: int, phi: float = 0.97) -> np.ndarray:
    eps = rng.normal(0, np.sqrt(1 - phi**2), n)
    out = np.empty(n)
    out[0] = rng.normal()
    for i in range(1, n):
        out[i] = phi * out[i - 1] + eps[i]
    return out


def _pct(z: np.ndarray, offset: float) -> np.ndarray:
    return 100 / (1 + np.exp(-(2.5 * z + offset)))


def make_long_frames(seed: int = 0) -> tuple[pd.DataFrame, pd.DataFrame]:
    rng = np.random.default_rng(seed)
    times = pd.date_range(START, END, freq="h", tz="UTC")
    forecasts, labels = [], []
    for site in SITES:
        dry = -2.5 if "observatory" in site.tags else -1.0  # observatories: clearer skies
        season = np.sin(2 * np.pi * times.day_of_year.to_numpy() / 365.25) * 0.6
        z = {layer: _ar1(rng, len(times)) + season for layer in ("low", "mid", "high")}
        truth = {layer: _pct(z[layer], dry) for layer in z}
        total = 100 * (1 - np.prod([1 - truth[k] / 100 for k in truth], axis=0))
        labels.append(pd.DataFrame({
            "site_id": site.id, "time": times, "provider": "era5", "model": "era5",
            "cloud_cover": total, "cloud_cover_low": truth["low"],
            "cloud_cover_mid": truth["mid"], "cloud_cover_high": truth["high"],
        }))
        for model, (noise, bias) in MODELS.items():
            layers = {k: _pct(z[k] + rng.normal(0, noise, len(times)) + bias, dry) for k in z}
            tot = 100 * (1 - np.prod([1 - layers[k] / 100 for k in layers], axis=0))
            forecasts.append(pd.DataFrame({
                "site_id": site.id, "time": times, "provider": "open_meteo_archive",
                "model": model, "elevation_m": 500.0, "cloud_cover": tot,
                "cloud_cover_low": layers["low"], "cloud_cover_mid": layers["mid"],
                "cloud_cover_high": layers["high"],
                "relative_humidity_2m": np.clip(50 + 0.4 * layers["low"]
                                                + rng.normal(0, 5, len(times)), 0, 100),
            }))
    return pd.concat(forecasts, ignore_index=True), pd.concat(labels, ignore_index=True)


@pytest.fixture(scope="session")
def long_frames() -> tuple[pd.DataFrame, pd.DataFrame]:
    return make_long_frames()


@pytest.fixture(scope="session")
def dataset(long_frames) -> pd.DataFrame:
    forecasts, labels = long_frames
    return build_dataset(forecasts, labels, SITES)


@pytest.fixture(scope="session")
def config() -> TrainConfig:
    base = TrainConfig()
    return replace(base, split=SplitConfig(val_start=date(2025, 7, 1),
                                           test_start=date(2025, 10, 1)),
                   max_boost_rounds=300, early_stopping_rounds=20)


@pytest.fixture(scope="session")
def trained(dataset, config):
    from weather_model.train import train_and_evaluate

    return train_and_evaluate(dataset, config, version="test", leave_one_region_out=True)
