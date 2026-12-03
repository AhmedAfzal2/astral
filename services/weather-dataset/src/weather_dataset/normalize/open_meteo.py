"""Open-Meteo responses (forecast, air quality, historical forecast, ERA5 archive) -> common format.

With several models, Open-Meteo suffixes each variable: `cloud_cover_ecmwf_ifs025`.
With one model (or none), keys are bare: `cloud_cover`. Both shapes are handled.
Open-Meteo already uses our units (%, degC, km/h, m, mm, ug/m3), so no conversion is needed.
"""

from __future__ import annotations

from collections.abc import Sequence
from typing import Any

import pandas as pd

from weather_dataset.schema import VALUE_COLUMNS, empty_frame


def normalize_open_meteo(
    payload: dict[str, Any],
    *,
    provider: str,
    models: Sequence[str] | None = None,
    default_model: str | None = None,
) -> pd.DataFrame:
    """Return one row per (time, model). site_id is added by the caller."""
    hourly = payload.get("hourly") if isinstance(payload, dict) else None
    if not hourly or not hourly.get("time"):
        return empty_frame()

    times = pd.to_datetime(hourly["time"], utc=True)  # we always request timezone=UTC
    series = {k: v for k, v in hourly.items() if k != "time"}
    blocks: list[pd.DataFrame] = []

    suffixed = [m for m in (models or ()) if any(k.endswith(f"_{m}") for k in series)]
    if suffixed:
        for model in suffixed:
            suffix = f"_{model}"
            cols = {k[: -len(suffix)]: v for k, v in series.items() if k.endswith(suffix)}
            blocks.append(_block(times, cols, model))
    else:
        model = default_model or (models[0] if models else provider)
        blocks.append(_block(times, series, model))

    frame = pd.concat(blocks, ignore_index=True)
    frame["provider"] = provider
    if "elevation" in payload:
        frame["elevation_m"] = float(payload["elevation"])
    return frame


def _block(times: pd.DatetimeIndex, cols: dict[str, list], model: str) -> pd.DataFrame:
    known = {k: v for k, v in cols.items() if k in VALUE_COLUMNS}
    block = pd.DataFrame(known, index=range(len(times)))
    block.insert(0, "time", times)
    block.insert(1, "model", model)
    return block
