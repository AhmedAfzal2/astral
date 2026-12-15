"""Model inputs. The API calls `prepare_features` and `window_features` too, so both stay in sync.

Input: a table from `weather_dataset.dataset.build_features` (one row per site and hour).
"""

from __future__ import annotations

import warnings
from collections.abc import Iterable, Sequence

import numpy as np
import pandas as pd

from weather_model.labels import shift_hours

#: Never inputs: keys, labels, bookkeeping, text columns.
NON_FEATURES: frozenset[str] = frozenset(
    {"site_id", "time", "region", "is_clear", "sky_class", "window_usable"}
)

#: Hourly columns summarised over the window (mean and max over its hours).
WINDOW_BASE: tuple[str, ...] = (
    "cloud_cover__mean",
    "cloud_cover__max",
    "cloud_cover__spread",
    "cloud_cover_low__mean",
    "cloud_cover_mid__mean",
    "cloud_cover_high__mean",
    "obstructing__mean",
)


def prepare_features(table: pd.DataFrame) -> pd.DataFrame:
    """Add derived columns. Pure function of each row, so safe for training and serving."""
    table = table.copy()
    if {"cloud_cover_low__mean", "cloud_cover_mid__mean"} <= set(table.columns):
        # The label rule is about low + mid together, so give the model that sum directly.
        table["obstructing__mean"] = (
            table["cloud_cover_low__mean"] + table["cloud_cover_mid__mean"]
        ).clip(upper=100)
    return table


def select_feature_columns(
    table: pd.DataFrame, excluded: Iterable[str] = (), drop_models: Sequence[str] = ()
) -> list[str]:
    """Numeric input columns, in a stable order. `drop_models` removes per-model columns."""
    excluded = set(excluded) | NON_FEATURES
    cols = []
    for col in table.columns:
        if col in excluded or col.startswith("label_"):
            continue
        if any(col.endswith(f"__{m}") for m in drop_models):
            continue
        if pd.api.types.is_numeric_dtype(table[col]) and not pd.api.types.is_bool_dtype(
            table[col]
        ):
            cols.append(col)
    return sorted(cols)


def window_features(table: pd.DataFrame, window_hours: int) -> pd.DataFrame:
    """Summaries of the next `window_hours` hours (this one included) per site.

    Columns: win_mean__<col>, win_max__<col> for each WINDOW_BASE column present.
    Missing hours (end of the night, data gaps) are skipped, not treated as zero.
    """
    out = {}
    for col in WINDOW_BASE:
        if col not in table.columns:
            continue
        stack = np.column_stack([shift_hours(table, col, k) for k in range(window_hours)])
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", category=RuntimeWarning)  # all-NaN rows -> NaN
            out[f"win_mean__{col}"] = np.nanmean(stack, axis=1)
            out[f"win_max__{col}"] = np.nanmax(stack, axis=1)
    return pd.DataFrame(out, index=table.index)
