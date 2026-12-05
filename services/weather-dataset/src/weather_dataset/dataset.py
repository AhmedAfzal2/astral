"""Build the training table: archived forecasts (features) joined to ERA5 (labels), dark hours only.

One row = one site at one dark UTC hour. Columns:
  keys      site_id, time
  features  <variable>__<model> per archived variable and model (cloud_cover__gfs_seamless)
            <cloud variable>__mean / __spread / __min / __max across models
            (disagreement = uncertainty)
            lat, lon, elevation_m, region, hour_utc, solar_hour, doy_sin, doy_cos, sun_alt_deg
  labels    label_cloud_cover (+ low/mid/high), is_clear (label_cloud_cover < threshold)

Train/test splitting is deliberately NOT done here: it belongs to the training step, which
must split by time (never randomly) to avoid leaking the future into training.

`build_features` is public because the live weather API builds its model inputs with the very
same code; training and serving can then never disagree about what a feature means.
"""

from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from datetime import UTC, datetime
from pathlib import Path

import numpy as np
import pandas as pd
from weather_logger.models import Location

from weather_dataset.archive import load_archive
from weather_dataset.schema import CLOUD_COLUMNS, VALUE_COLUMNS
from weather_dataset.sun import NAUTICAL_DARK, solar_altitude_deg

REGION_TAGS = (
    "pakistan", "south_asia", "middle_east", "east_asia", "southeast_asia",
    "oceania", "africa", "europe", "north_america", "south_america",
)


@dataclass(frozen=True, slots=True)
class BuildConfig:
    clear_threshold_pct: float = 20.0
    dark_sun_alt_deg: float = NAUTICAL_DARK


AGGREGATES: tuple[str, ...] = ("mean", "spread", "min", "max")


def build_features(forecasts: pd.DataFrame, sites: list[Location]) -> pd.DataFrame:
    """Common-format forecasts -> one row per (site, hour) with every model input. All hours.

    Used by `build_dataset` for training and by the weather API at prediction time.
    """
    table = _wide_features(forecasts)
    meta = pd.DataFrame([
        {"site_id": s.id, "lat": s.lat, "lon": s.lon, "region": _region(s)} for s in sites
    ])
    table = table.merge(meta, on="site_id", how="inner")

    elevation = forecasts.groupby("site_id")["elevation_m"].first() \
        if "elevation_m" in forecasts else None
    table["elevation_m"] = table["site_id"].map(elevation) if elevation is not None else np.nan

    t = table["time"].dt
    table["hour_utc"] = t.hour
    table["solar_hour"] = (t.hour + table["lon"] / 15.0) % 24  # local solar time
    doy = 2 * np.pi * (t.day_of_year - 1) / 365.25
    table["doy_sin"], table["doy_cos"] = np.sin(doy), np.cos(doy)
    table["sun_alt_deg"] = solar_altitude_deg(table["time"], table["lat"], table["lon"])
    return table


def build_dataset(
    forecasts: pd.DataFrame,
    labels: pd.DataFrame,
    sites: list[Location],
    config: BuildConfig | None = None,
) -> pd.DataFrame:
    config = config or BuildConfig()
    table = build_features(forecasts, sites).merge(
        _labels(labels), on=["site_id", "time"], how="inner"
    )
    if table.empty:
        raise ValueError("No overlapping (site, time) rows between forecasts and labels")

    table = table[table["sun_alt_deg"] < config.dark_sun_alt_deg].copy()
    table["is_clear"] = (table["label_cloud_cover"] < config.clear_threshold_pct).astype("int8")
    return table.sort_values(["site_id", "time"], ignore_index=True)


def _wide_features(forecasts: pd.DataFrame) -> pd.DataFrame:
    values = [c for c in VALUE_COLUMNS if c in forecasts.columns]
    wide = forecasts.pivot_table(index=["site_id", "time"], columns="model", values=values,
                                 aggfunc="first")
    wide.columns = [f"{var}__{model}" for var, model in wide.columns]
    return add_model_aggregates(wide).reset_index()


def add_model_aggregates(wide: pd.DataFrame, models: list[str] | None = None) -> pd.DataFrame:
    """Add <cloud variable>__mean/spread/min/max across `models` (default: every model present).

    Public so that ablations (e.g. "without ECMWF") can recompute the aggregates from a
    subset of models instead of leaking the dropped model through the mean.
    """
    wide = wide.copy()
    for var in CLOUD_COLUMNS:
        prefix = f"{var}__"
        present = [c for c in wide.columns
                   if c.startswith(prefix) and c[len(prefix):] not in AGGREGATES]
        cols = present if models is None else [c for c in present
                                               if c[len(prefix):] in set(models)]
        wide = wide.drop(columns=[f"{prefix}{agg}" for agg in AGGREGATES], errors="ignore")
        if not cols:
            continue
        block = wide[cols]
        wide[f"{prefix}mean"] = block.mean(axis=1)
        wide[f"{prefix}spread"] = block.std(axis=1)
        wide[f"{prefix}min"] = block.min(axis=1)
        wide[f"{prefix}max"] = block.max(axis=1)
    return wide


def _labels(labels: pd.DataFrame) -> pd.DataFrame:
    cols = [c for c in CLOUD_COLUMNS if c in labels.columns]
    out = labels[["site_id", "time", *cols]].drop_duplicates(["site_id", "time"])
    return out.rename(columns={c: f"label_{c}" for c in cols}).dropna(
        subset=["label_cloud_cover"]
    )


def _region(site: Location) -> str:
    tags = set(site.tags)
    if "pakistan" in tags:
        return "pakistan"
    return next((t for t in REGION_TAGS if t in tags), "other")


@dataclass(slots=True)
class Manifest:
    created_at: str
    rows: int
    sites: int
    time_start: str
    time_end: str
    clear_rate: float
    rows_by_region: dict[str, int]
    config: dict
    feature_columns: list[str]


def build_from_archive(
    data_dir: Path, sites: list[Location], config: BuildConfig | None = None
) -> tuple[Path, Manifest]:
    config = config or BuildConfig()
    table = build_dataset(
        load_archive(data_dir, "forecast"), load_archive(data_dir, "label"), sites, config
    )
    out_dir = data_dir / "datasets"
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / "cloud_v0.parquet"
    table.to_parquet(path, index=False)

    non_features = {"site_id", "time", "region", "is_clear"}
    manifest = Manifest(
        created_at=datetime.now(UTC).isoformat(timespec="seconds"),
        rows=len(table),
        sites=table["site_id"].nunique(),
        time_start=str(table["time"].min()),
        time_end=str(table["time"].max()),
        clear_rate=round(float(table["is_clear"].mean()), 4),
        rows_by_region={k: int(v) for k, v in table["region"].value_counts().items()},
        config=asdict(config),
        feature_columns=[c for c in table.columns
                         if c not in non_features and not c.startswith("label_")],
    )
    path.with_suffix(".manifest.json").write_text(json.dumps(asdict(manifest), indent=2))
    return path, manifest
