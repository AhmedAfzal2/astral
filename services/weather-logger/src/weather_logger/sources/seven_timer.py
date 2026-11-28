"""7Timer! ASTRO product (no API key). GFS-based; 3-hourly; gives seeing + transparency indices.

7Timer keeps NO archive, which is exactly why we log it: data not captured now is gone.
Response: {"init": "YYYYMMDDHH", "dataseries": [{"timepoint": 3, "cloudcover": 1..9,
"seeing": 1..8, "transparency": 1..8, "rh2m": ..., ...}, ...]}
"""

from __future__ import annotations

from typing import Any

from weather_logger.models import Location
from weather_logger.sources.base import ForecastSource


class SevenTimerAstro(ForecastSource):
    name = "seven_timer_astro"
    url = "https://www.7timer.info/bin/api.pl"

    def build_request(self, location: Location) -> tuple[str, dict[str, Any]]:
        return self.url, {
            "lon": location.lon,
            "lat": location.lat,
            "product": "astro",
            "output": "json",
        }
