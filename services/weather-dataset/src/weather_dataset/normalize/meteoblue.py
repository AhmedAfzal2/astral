"""meteoblue packages (basic-1h, clouds-3h, ...) -> common format.

Each package arrives as a `data_<resolution>` block with a `time` list ("YYYY-MM-DD HH:MM",
UTC because we request tz=UTC) and one list per variable. Blocks are merged on time, so
3-hourly values appear every third hour and are NaN in between. Units are read from the
payload's `units` section, so wind is converted to km/h whatever meteoblue sends.
"""

from __future__ import annotations

from typing import Any

import pandas as pd

from weather_dataset.schema import empty_frame

RENAME = {
    "totalcloudcover": "cloud_cover",
    "lowclouds": "cloud_cover_low",
    "midclouds": "cloud_cover_mid",
    "highclouds": "cloud_cover_high",
    "relativehumidity": "relative_humidity_2m",
    "temperature": "temperature_2m",
    "windspeed": "wind_speed_10m",
    "precipitation": "precipitation",
    "visibility": "visibility",
}

WIND_TO_KMH = {"ms-1": 3.6, "m/s": 3.6, "kmh": 1.0, "km/h": 1.0, "kn": 1.852, "mph": 1.609344}
VISIBILITY_TO_M = {"m": 1.0, "km": 1000.0}


def normalize_meteoblue(payload: dict[str, Any]) -> pd.DataFrame:
    if not isinstance(payload, dict):
        return empty_frame()
    units = payload.get("units") or {}

    frames = []
    for key in ("data_1h", "data_3h"):
        block = payload.get(key)
        if not isinstance(block, dict) or not block.get("time"):
            continue
        cols = {RENAME[k]: v for k, v in block.items() if k in RENAME}
        if not cols:
            continue
        frame = pd.DataFrame(cols, index=pd.to_datetime(block["time"], utc=True))
        frames.append(frame)
    if not frames:
        return empty_frame()

    merged = frames[0]
    for extra in frames[1:]:  # 1h values win where both packages report the same variable
        merged = merged.combine_first(extra)
    merged = merged.rename_axis("time").reset_index()

    if "wind_speed_10m" in merged:
        factor = WIND_TO_KMH.get(str(units.get("windspeed", "ms-1")).lower(), 3.6)
        merged["wind_speed_10m"] = pd.to_numeric(merged["wind_speed_10m"]) * factor
    if "visibility" in merged:
        factor = VISIBILITY_TO_M.get(str(units.get("visibility", "m")).lower(), 1.0)
        merged["visibility"] = pd.to_numeric(merged["visibility"]) * factor

    run = (payload.get("metadata") or {}).get("modelrun_utc")
    merged["issued_at"] = pd.to_datetime(run, utc=True) if run else pd.NaT
    merged["provider"] = "meteoblue"
    merged["model"] = "meteoblue"
    if "height" in (payload.get("metadata") or {}):
        merged["elevation_m"] = float(payload["metadata"]["height"])
    return merged
