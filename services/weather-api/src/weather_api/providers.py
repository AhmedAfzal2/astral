"""Fetch live data from the same providers the logger records, in the common format.

Reuses the logger's HTTP client (retries, timeouts, User-Agent) and its model/variable
lists, and the dataset package's converters, so live data is shaped exactly like the
training data. Only the cloud forecast is essential; air quality and 7Timer are optional
and their failure is reported, not fatal.
"""

from __future__ import annotations

import json
import logging
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from datetime import date
from typing import Any

import pandas as pd
from weather_dataset.normalize import normalize_open_meteo, normalize_seven_timer
from weather_logger.http import FetchError, HttpClient
from weather_logger.sources.open_meteo import (
    AIR_QUALITY_VARIABLES,
    FORECAST_MODELS,
    FORECAST_VARIABLES,
    OpenMeteoAirQuality,
    OpenMeteoForecast,
)
from weather_logger.sources.seven_timer import SevenTimerAstro

from weather_api.cache import TTLCache

log = logging.getLogger(__name__)


class ForecastUnavailable(Exception):
    """The essential cloud forecast could not be fetched."""


@dataclass(frozen=True, slots=True)
class SourceStatus:
    name: str
    ok: bool
    detail: str | None = None
    credit: str | None = None


@dataclass(slots=True)
class LiveData:
    forecast: pd.DataFrame                     # common format, one row per (time, model)
    air: pd.DataFrame | None = None            # CAMS aerosol/dust per hour
    seeing: pd.DataFrame | None = None         # 7Timer seeing/transparency (3-hourly)
    sources: list[SourceStatus] = field(default_factory=list)


OPEN_METEO_CREDIT = "Weather data by Open-Meteo.com (CC BY 4.0)"
CAMS_CREDIT = "Air quality: Copernicus CAMS via Open-Meteo.com (CC BY 4.0)"
SEVEN_TIMER_CREDIT = "Seeing: 7Timer! (www.7timer.info)"


class LiveFetcher:
    """Fetches the three providers in parallel and caches results per place and date range."""

    def __init__(self, http: HttpClient, cache_ttl_s: float = 1800.0) -> None:
        self._http = http
        self._cache: TTLCache[LiveData] = TTLCache(cache_ttl_s)

    def fetch(self, lat: float, lon: float, first: date, last: date) -> LiveData:
        # 2 decimals ~ 1 km: finer than any forecast grid, so nearby users share one fetch.
        key = (round(lat, 2), round(lon, 2), first, last)
        cached = self._cache.get(key)
        if cached is not None:
            return cached

        jobs: dict[str, Callable[[], Any]] = {
            "forecast": lambda: self._forecast(lat, lon, first, last),
            "air": lambda: self._air(lat, lon, first, last),
            "seeing": lambda: self._seeing(lat, lon),
        }
        with ThreadPoolExecutor(max_workers=len(jobs)) as pool:
            futures = {name: pool.submit(job) for name, job in jobs.items()}
        results, statuses = {}, []
        credits = {"forecast": OPEN_METEO_CREDIT, "air": CAMS_CREDIT,
                   "seeing": SEVEN_TIMER_CREDIT}
        labels = {"forecast": "open_meteo_forecast", "air": "open_meteo_air_quality",
                  "seeing": "seven_timer_astro"}
        for name, future in futures.items():
            try:
                results[name] = future.result()
                statuses.append(SourceStatus(labels[name], True, credit=credits[name]))
            except (FetchError, ValueError, KeyError, TypeError) as exc:
                log.warning("%s failed: %s", labels[name], exc)
                results[name] = None
                statuses.append(SourceStatus(labels[name], False, detail=str(exc)[:200]))

        forecast = results["forecast"]
        if forecast is None or forecast.empty:
            raise ForecastUnavailable(
                next(s.detail for s in statuses if s.name == "open_meteo_forecast")
                or "empty forecast"
            )
        data = LiveData(forecast, results["air"], results["seeing"], statuses)
        self._cache.put(key, data)
        return data

    def _forecast(self, lat: float, lon: float, first: date, last: date) -> pd.DataFrame:
        payload = self._http.get(OpenMeteoForecast.url, {
            "latitude": lat, "longitude": lon,
            "hourly": ",".join(FORECAST_VARIABLES), "models": ",".join(FORECAST_MODELS),
            "start_date": first.isoformat(), "end_date": last.isoformat(), "timezone": "UTC",
        }).json()
        return normalize_open_meteo(payload, provider="open_meteo", models=FORECAST_MODELS)

    def _air(self, lat: float, lon: float, first: date, last: date) -> pd.DataFrame:
        payload = self._http.get(OpenMeteoAirQuality.url, {
            "latitude": lat, "longitude": lon, "hourly": ",".join(AIR_QUALITY_VARIABLES),
            "start_date": first.isoformat(), "end_date": last.isoformat(), "timezone": "UTC",
        }).json()
        return normalize_open_meteo(payload, provider="open_meteo_aq", default_model="cams")

    def _seeing(self, lat: float, lon: float) -> pd.DataFrame:
        # 7Timer sends JSON with a text/plain content type; parse the body ourselves.
        response = self._http.get(SevenTimerAstro.url, {
            "lon": lon, "lat": lat, "product": "astro", "output": "json",
        })
        return normalize_seven_timer(json.loads(response.text))
