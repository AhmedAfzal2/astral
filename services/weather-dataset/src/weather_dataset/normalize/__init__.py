"""Converters from each provider's raw response to the common format (see schema.py).

`normalize_record` handles one line of the logger's output, so logged data from any source
goes through a single entry point.
"""

from __future__ import annotations

from collections.abc import Callable
from typing import Any

import pandas as pd

from weather_dataset.normalize.meteoblue import normalize_meteoblue
from weather_dataset.normalize.open_meteo import normalize_open_meteo
from weather_dataset.normalize.seven_timer import normalize_seven_timer
from weather_dataset.schema import empty_frame, finalize


def _open_meteo_forecast(record: dict[str, Any]) -> pd.DataFrame:
    params = (record.get("request") or {}).get("params") or {}
    models = [m for m in str(params.get("models", "")).split(",") if m]
    return normalize_open_meteo(record["payload"], provider="open_meteo", models=models)


def _open_meteo_air_quality(record: dict[str, Any]) -> pd.DataFrame:
    return normalize_open_meteo(record["payload"], provider="open_meteo_aq", default_model="cams")


# Logger source name -> converter. Keep in step with weather_logger.sources.REGISTRY.
CONVERTERS: dict[str, Callable[[dict[str, Any]], pd.DataFrame]] = {
    "open_meteo_forecast": _open_meteo_forecast,
    "open_meteo_air_quality": _open_meteo_air_quality,
    "seven_timer_astro": lambda r: normalize_seven_timer(r["payload"]),
    "meteoblue": lambda r: normalize_meteoblue(r["payload"]),
}


class UnknownSourceError(ValueError):
    pass


def normalize_record(record: dict[str, Any]) -> pd.DataFrame:
    """One logged fetch -> common-format rows (empty for failed fetches)."""
    if record.get("status") != "ok" or record.get("payload") is None:
        return empty_frame()
    source = record.get("source")
    if source not in CONVERTERS:
        raise UnknownSourceError(f"No converter for source {source!r}")

    frame = CONVERTERS[source](record)
    if frame.empty:
        return empty_frame()

    frame["site_id"] = record["location"]["id"]
    frame["run_id"] = record.get("run_id")
    fetched = pd.Timestamp(record["requested_at"]).tz_convert("UTC")
    frame["fetched_at"] = fetched
    if "issued_at" not in frame:
        frame["issued_at"] = pd.NaT
    issued = pd.to_datetime(frame["issued_at"], utc=True)
    base = issued.where(issued.notna(), fetched)
    frame["lead_hours"] = (frame["time"] - base).dt.total_seconds() / 3600
    return finalize(frame)


__all__ = [
    "CONVERTERS",
    "UnknownSourceError",
    "normalize_meteoblue",
    "normalize_open_meteo",
    "normalize_record",
    "normalize_seven_timer",
]
