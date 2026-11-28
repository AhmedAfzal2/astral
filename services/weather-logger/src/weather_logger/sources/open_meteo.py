"""Open-Meteo (no API key). Free tier: non-commercial, <10,000 calls/day, CC-BY 4.0 attribution.

Two sources live here:
- Forecast API, several NWP models side by side -> the main ML features.
- Air Quality API (CAMS) -> aerosol/dust, i.e. the smog/haze signal clouds don't capture.

Docs: https://open-meteo.com/en/docs and https://open-meteo.com/en/docs/air-quality-api
"""

from __future__ import annotations

from typing import Any

from weather_logger.models import Location
from weather_logger.sources.base import ForecastSource

# Each model's values come back with a suffix, e.g. cloud_cover_ecmwf_ifs025.
FORECAST_MODELS: tuple[str, ...] = (
    "ecmwf_ifs025",
    "gfs_seamless",
    "icon_seamless",
    "gem_seamless",
)

FORECAST_VARIABLES: tuple[str, ...] = (
    "cloud_cover",
    "cloud_cover_low",
    "cloud_cover_mid",
    "cloud_cover_high",
    "relative_humidity_2m",
    "dew_point_2m",
    "temperature_2m",
    "visibility",
    "wind_speed_10m",
    "precipitation",
)

AIR_QUALITY_VARIABLES: tuple[str, ...] = (
    "aerosol_optical_depth",
    "dust",
    "pm2_5",
    "pm10",
)


class OpenMeteoForecast(ForecastSource):
    name = "open_meteo_forecast"
    url = "https://api.open-meteo.com/v1/forecast"

    def build_request(self, location: Location) -> tuple[str, dict[str, Any]]:
        return self.url, {
            "latitude": location.lat,
            "longitude": location.lon,
            "hourly": ",".join(FORECAST_VARIABLES),
            "models": ",".join(FORECAST_MODELS),
            "forecast_days": self._settings.forecast_days,
            "timezone": "UTC",
        }


class OpenMeteoAirQuality(ForecastSource):
    name = "open_meteo_air_quality"
    url = "https://air-quality-api.open-meteo.com/v1/air-quality"

    def build_request(self, location: Location) -> tuple[str, dict[str, Any]]:
        return self.url, {
            "latitude": location.lat,
            "longitude": location.lon,
            "hourly": ",".join(AIR_QUALITY_VARIABLES),
            "forecast_days": min(self._settings.forecast_days, 5),  # CAMS global horizon
            "timezone": "UTC",
        }
