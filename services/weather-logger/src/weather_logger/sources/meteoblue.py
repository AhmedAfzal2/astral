"""meteoblue (requires a free non-commercial API key). Optional: skipped when no key is set.

Free-trial keys can only use certain packages: basic-1h works, but clouds only at 3-hourly
resolution (clouds-3h, not clouds-1h). Open-Meteo already gives hourly cloud layers, so
meteoblue mainly adds an independent second opinion.
"""

from __future__ import annotations

from typing import Any

from weather_logger.models import Location
from weather_logger.sources.base import ForecastSource


class Meteoblue(ForecastSource):
    name = "meteoblue"
    secret_params = frozenset({"apikey"})
    base_url = "https://my.meteoblue.com/packages/"

    def unavailable_reason(self) -> str | None:
        if not self._settings.meteoblue_api_key:
            return "METEOBLUE_API_KEY not set"
        return None

    def build_request(self, location: Location) -> tuple[str, dict[str, Any]]:
        return self.base_url + self._settings.meteoblue_packages, {
            "lat": location.lat,
            "lon": location.lon,
            "format": "json",
            "tz": "UTC",
            "apikey": self._settings.meteoblue_api_key,
        }
