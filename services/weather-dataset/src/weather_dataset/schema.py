"""The common hourly format every provider is converted into.

One row = one provider/model's value for one site at one UTC hour. Converters return a
DataFrame with KEY_COLUMNS plus whichever VALUE_COLUMNS that provider supplies; missing
values are NaN. Units are fixed per column (see VALUE_COLUMNS) and converters must convert.
"""

from __future__ import annotations

import pandas as pd

KEY_COLUMNS: tuple[str, ...] = (
    "site_id",      # Location.id from the logger's locations.json
    "time",         # forecast valid time, UTC (tz-aware)
    "provider",     # open_meteo, open_meteo_aq, open_meteo_archive, era5, seven_timer, meteoblue
    "model",        # NWP model, e.g. ecmwf_ifs025; provider name when there is only one
)

META_COLUMNS: tuple[str, ...] = (
    "issued_at",    # model run time if the provider says (UTC), else NaT
    "fetched_at",   # when we requested it (logged data only)
    "lead_hours",   # time - issued_at (or - fetched_at when issued_at unknown)
    "run_id",       # logger run id (logged data only)
    "elevation_m",  # grid-cell elevation reported by the provider
)

# column -> unit. Everything a converter emits must be one of these.
VALUE_COLUMNS: dict[str, str] = {
    "cloud_cover": "%",
    "cloud_cover_low": "%",
    "cloud_cover_mid": "%",
    "cloud_cover_high": "%",
    "relative_humidity_2m": "%",
    "dew_point_2m": "degC",
    "temperature_2m": "degC",
    "visibility": "m",
    "wind_speed_10m": "km/h",
    "precipitation": "mm",
    "aerosol_optical_depth": "1",
    "dust": "ug/m3",
    "pm2_5": "ug/m3",
    "pm10": "ug/m3",
    "seeing_arcsec": "arcsec",
    "transparency_mag": "mag/airmass",
}

CLOUD_COLUMNS: tuple[str, ...] = (
    "cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high",
)


def empty_frame() -> pd.DataFrame:
    return pd.DataFrame({c: pd.Series(dtype="object") for c in KEY_COLUMNS})


def finalize(frame: pd.DataFrame) -> pd.DataFrame:
    """Enforce column order and dtypes; drop rows where every value is missing."""
    if frame.empty:
        return empty_frame()
    values = [c for c in VALUE_COLUMNS if c in frame.columns]
    frame = frame.dropna(subset=values, how="all") if values else frame.iloc[0:0]
    for col in values:
        frame[col] = pd.to_numeric(frame[col], errors="coerce").astype("float64")
    ordered = [c for c in (*KEY_COLUMNS, *META_COLUMNS) if c in frame.columns] + values
    return frame[ordered].sort_values(["site_id", "time", "provider", "model"],
                                      ignore_index=True)
