"""Turn ERA5 cloud layers into the training targets.

1. `sky_class`: one of three classes per hour (see LabelConfig).
2. `window_usable`: 1 if this hour and the next (window_hours - 1) dark hours are all usable
   (clear or thin-high), 0 if any of them is blocked. Predicted directly by its own model,
   because neighbouring hours are strongly correlated: multiplying hourly probabilities
   would badly underestimate the chance of a clear stretch.
"""

from __future__ import annotations

from enum import IntEnum

import numpy as np
import pandas as pd

from weather_model.config import LabelConfig


class SkyClass(IntEnum):
    CLEAR = 0
    THIN_HIGH = 1
    BLOCKED = 2


CLASS_NAMES: tuple[str, ...] = tuple(c.name.lower() for c in SkyClass)  # clear, thin_high, blocked
LABEL_LAYERS = ("label_cloud_cover_low", "label_cloud_cover_mid", "label_cloud_cover_high")


def sky_class(low, mid, high, config: LabelConfig | None = None) -> np.ndarray:
    """Vectorised class per hour as float (NaN where the layers needed are missing)."""
    config = config or LabelConfig()
    low, mid, high = (np.asarray(x, dtype=float) for x in (low, mid, high))
    obstructing = low + mid
    blocked = obstructing >= config.blocked_pct
    out = np.where(
        blocked,
        SkyClass.BLOCKED,
        np.where(high >= config.thin_high_pct, SkyClass.THIN_HIGH, SkyClass.CLEAR),
    ).astype(float)
    # Blocked is known as soon as low + mid is known; the other two also need `high`.
    out[np.isnan(obstructing) | (~blocked & np.isnan(high))] = np.nan
    return out


def shift_hours(table: pd.DataFrame, column: str, hours: int) -> np.ndarray:
    """Value of `column` at the same site `hours` later (NaN if that row doesn't exist).

    Works on time, not row position, so a gap (daytime, missing data) never joins two
    different nights together.
    """
    series = table.set_index(["site_id", "time"])[column]
    target = pd.MultiIndex.from_arrays(
        [table["site_id"], table["time"] + pd.Timedelta(hours=hours)]
    )
    return series.reindex(target).to_numpy()


def window_label(table: pd.DataFrame, window_hours: int) -> np.ndarray:
    """1.0 usable window, 0.0 not usable, NaN unknown (window runs past the dark hours)."""
    classes = np.column_stack(
        [shift_hours(table, "sky_class", k) for k in range(window_hours)]
    )
    any_blocked = (classes == SkyClass.BLOCKED).any(axis=1)
    all_known = ~np.isnan(classes).any(axis=1)
    out = np.full(len(table), np.nan)
    out[all_known] = 1.0
    out[any_blocked] = 0.0  # a known blocked hour settles it even if others are unknown
    return out


def add_labels(table: pd.DataFrame, config: LabelConfig | None = None) -> pd.DataFrame:
    """Add `sky_class` (int8) and `window_usable` (float, NaN = unknown); drop unlabelled hours."""
    config = config or LabelConfig()
    missing = [c for c in LABEL_LAYERS if c not in table.columns]
    if missing:
        raise ValueError(
            f"Dataset has no {missing}. Rebuild it with weather-dataset build-dataset "
            "(labels must include ERA5 low/mid/high cloud layers)."
        )
    table = table.copy()
    table["sky_class"] = sky_class(*(table[c] for c in LABEL_LAYERS), config=config)
    table = table.dropna(subset=["sky_class"]).reset_index(drop=True)
    table["sky_class"] = table["sky_class"].astype("int8")
    table["window_usable"] = window_label(table, config.window_hours)
    return table
