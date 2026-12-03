from __future__ import annotations

import pytest
from weather_logger.models import Location

ISLAMABAD = Location(id="islamabad", name="Islamabad", lat=33.68, lon=73.05,
                     tags=("pakistan", "south_asia", "city"))
PARANAL = Location(id="paranal", name="Paranal", lat=-24.63, lon=-70.40,
                   tags=("global", "south_america", "observatory"))


@pytest.fixture
def open_meteo_multi() -> dict:
    """Shape of a multi-model Open-Meteo forecast response (variables suffixed by model)."""
    times = ["2026-11-28T18:00", "2026-11-28T19:00", "2026-11-28T20:00"]
    return {
        "latitude": 33.7, "longitude": 73.05, "elevation": 540.0,
        "hourly": {
            "time": times,
            "cloud_cover_ecmwf_ifs025": [10, 20, 30],
            "cloud_cover_low_ecmwf_ifs025": [0, 5, 10],
            "relative_humidity_2m_ecmwf_ifs025": [50, 55, 60],
            "cloud_cover_gfs_seamless": [40, None, 60],
            "cloud_cover_low_gfs_seamless": [5, None, 15],
            "relative_humidity_2m_gfs_seamless": [52, None, 62],
        },
    }


@pytest.fixture
def seven_timer_payload() -> dict:
    return {
        "product": "astro", "init": "2026112812",
        "dataseries": [
            {"timepoint": 3, "cloudcover": 1, "seeing": 3, "transparency": 2,
             "lifted_index": 10, "rh2m": 2, "wind10m": {"direction": "N", "speed": 2},
             "temp2m": 12, "prec_type": "none"},
            {"timepoint": 6, "cloudcover": 9, "seeing": -9999, "transparency": 8,
             "lifted_index": 10, "rh2m": 16, "wind10m": {"direction": "N", "speed": 2},
             "temp2m": 9, "prec_type": "none"},
        ],
    }


@pytest.fixture
def meteoblue_payload() -> dict:
    return {
        "metadata": {"modelrun_utc": "2026-11-28 00:00", "height": 545},
        "units": {"windspeed": "ms-1", "temperature": "C", "totalcloudcover": "percent"},
        "data_1h": {
            "time": ["2026-11-28 18:00", "2026-11-28 19:00", "2026-11-28 20:00",
                     "2026-11-28 21:00"],
            "temperature": [10.0, 9.0, 8.5, 8.0],
            "windspeed": [2.0, 1.0, 0.0, 1.5],
            "relativehumidity": [60, 62, 65, 70],
        },
        "data_3h": {
            "time": ["2026-11-28 18:00", "2026-11-28 21:00"],
            "totalcloudcover": [15, 80],
            "lowclouds": [0, 40],
        },
    }


def logged_record(source: str, payload: dict, params: dict | None = None,
                  status: str = "ok", site: Location = ISLAMABAD) -> dict:
    """A logger output line (see weather_logger.models.FetchRecord)."""
    return {
        "schema_version": 1, "run_id": "20261128T121500Z", "source": source,
        "location": site.to_dict(), "requested_at": "2026-11-28T12:15:00+00:00",
        "duration_ms": 120, "status": status, "http_status": 200 if status == "ok" else 500,
        "request": {"url": "https://example.test", "params": params or {}},
        "payload": payload if status == "ok" else None,
        "error": None if status == "ok" else "HTTP 500",
    }
