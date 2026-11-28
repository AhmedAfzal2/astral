"""Source registry. Register new providers here."""

from __future__ import annotations

from weather_logger.config import ConfigError, Settings
from weather_logger.http import HttpClient
from weather_logger.sources.base import ForecastSource
from weather_logger.sources.meteoblue import Meteoblue
from weather_logger.sources.open_meteo import OpenMeteoAirQuality, OpenMeteoForecast
from weather_logger.sources.seven_timer import SevenTimerAstro

REGISTRY: dict[str, type[ForecastSource]] = {
    cls.name: cls
    for cls in (OpenMeteoForecast, OpenMeteoAirQuality, SevenTimerAstro, Meteoblue)
}


def build_sources(
    names: list[str] | None, http: HttpClient, settings: Settings
) -> list[ForecastSource]:
    """Instantiate the requested sources (all registered ones when names is None)."""
    selected = names or list(REGISTRY)
    unknown = [n for n in selected if n not in REGISTRY]
    if unknown:
        raise ConfigError(f"Unknown source(s): {unknown}. Available: {sorted(REGISTRY)}")
    return [REGISTRY[n](http, settings) for n in selected]


__all__ = ["REGISTRY", "ForecastSource", "build_sources"]
