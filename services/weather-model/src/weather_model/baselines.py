"""Reference forecasts the model has to beat. Each returns probabilities, shape (n, 3).

climatology   how often each class happened at this site in this calendar month (train only)
raw_model     one weather model's own cloud layers put through the label rule (as-is, 0/1)
model_vote    share of the weather models whose layers give each class
"""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from weather_model.config import LabelConfig
from weather_model.labels import SkyClass, sky_class

N_CLASSES = len(SkyClass)


def season_month(time: pd.Series, lat: pd.Series) -> np.ndarray:
    """Calendar month, shifted 6 months south of the equator so seasons line up worldwide."""
    month = time.dt.month.to_numpy()
    south = np.asarray(lat, float) < 0
    return np.where(south, (month + 5) % 12 + 1, month)


def season_name(time: pd.Series, lat: pd.Series) -> np.ndarray:
    names = {12: "winter", 1: "winter", 2: "winter", 3: "spring", 4: "spring", 5: "spring",
             6: "summer", 7: "summer", 8: "summer", 9: "autumn", 10: "autumn", 11: "autumn"}
    return np.array([names[m] for m in season_month(time, lat)])


@dataclass(slots=True)
class Climatology:
    """Class frequencies per (site, month), shrunk toward the worldwide (season-month) rate.

    Shrinkage (`strength` pseudo-counts) keeps rare site-months from giving 0% or 100%,
    and a site never seen in training (a new location) gets the worldwide rate.
    """

    strength: float = 20.0
    by_site: pd.DataFrame | None = None  # index (site_id, month) -> class probabilities
    by_season: pd.DataFrame | None = None  # index season month -> class probabilities
    overall: np.ndarray = field(default_factory=lambda: np.full(N_CLASSES, 1 / N_CLASSES))

    def fit(self, table: pd.DataFrame) -> Climatology:
        counts = pd.DataFrame(np.eye(N_CLASSES)[table["sky_class"].to_numpy()])
        counts["site_id"] = table["site_id"].astype(str).to_numpy()
        counts["month"] = table["time"].dt.month.to_numpy()
        counts["smonth"] = season_month(table["time"], table["lat"])
        classes = list(range(N_CLASSES))
        self.overall = counts[classes].mean().to_numpy()

        season = counts.groupby("smonth")[classes].agg(["sum", "count"])
        self.by_season = self._shrink(season, np.tile(self.overall, (len(season), 1)))

        site = counts.groupby(["site_id", "month"]).agg(
            **{f"{k}_sum": (k, "sum") for k in classes}, n=(0, "count"),
            smonth=("smonth", "first"),
        )
        prior = self.by_season.reindex(site["smonth"]).fillna(
            pd.Series(self.overall, index=classes)
        ).to_numpy()
        sums = site[[f"{k}_sum" for k in classes]].to_numpy()
        n = site["n"].to_numpy()[:, None]
        self.by_site = pd.DataFrame(
            (sums + self.strength * prior) / (n + self.strength), index=site.index,
            columns=classes,
        )
        return self

    def _shrink(self, grouped: pd.DataFrame, prior: np.ndarray) -> pd.DataFrame:
        sums = np.column_stack([grouped[(k, "sum")] for k in range(N_CLASSES)])
        n = grouped[(0, "count")].to_numpy()[:, None]
        return pd.DataFrame(
            (sums + self.strength * prior) / (n + self.strength), index=grouped.index,
            columns=list(range(N_CLASSES)),
        )

    def predict(self, table: pd.DataFrame) -> np.ndarray:
        if self.by_site is None or self.by_season is None:
            raise RuntimeError("Climatology.fit must be called first")
        keys = pd.MultiIndex.from_arrays(
            [table["site_id"].astype(str), table["time"].dt.month]
        )
        out = self.by_site.reindex(keys).to_numpy(dtype=float, copy=True)
        missing = np.isnan(out).any(axis=1)
        if missing.any():
            smonth = season_month(table["time"], table["lat"])[missing]
            season = self.by_season.reindex(smonth).to_numpy(dtype=float, copy=True)
            season[np.isnan(season).any(axis=1)] = self.overall
            out[missing] = season
        return out


def _model_classes(table: pd.DataFrame, model: str, config: LabelConfig) -> np.ndarray:
    cols = [f"cloud_cover_{layer}__{model}" for layer in ("low", "mid", "high")]
    if not set(cols) <= set(table.columns):
        return np.full(len(table), np.nan)
    return sky_class(*(table[c] for c in cols), config=config)


def raw_model(
    table: pd.DataFrame, model: str, config: LabelConfig, fallback: np.ndarray
) -> np.ndarray:
    """0/1 forecast from one model's own layers; `fallback` rows where that model has no data."""
    classes = _model_classes(table, model, config)
    out = fallback.copy()
    ok = ~np.isnan(classes)
    out[ok] = np.eye(N_CLASSES)[classes[ok].astype(int)]
    return out


def model_vote(
    table: pd.DataFrame, models: Sequence[str], config: LabelConfig, fallback: np.ndarray
) -> np.ndarray:
    """Fraction of available models voting for each class."""
    votes = np.zeros((len(table), N_CLASSES))
    for model in models:
        classes = _model_classes(table, model, config)
        ok = ~np.isnan(classes)
        votes[ok, classes[ok].astype(int)] += 1
    total = votes.sum(axis=1, keepdims=True)
    return np.where(total > 0, votes / np.where(total > 0, total, 1), fallback)


def available_models(table: pd.DataFrame) -> list[str]:
    """Weather models with full low/mid/high layers in the table."""
    prefix = "cloud_cover_low__"
    candidates = {c[len(prefix):] for c in table.columns if c.startswith(prefix)}
    candidates -= {"mean", "spread", "min", "max"}
    return sorted(
        m for m in candidates
        if {f"cloud_cover_mid__{m}", f"cloud_cover_high__{m}"} <= set(table.columns)
    )


@dataclass(slots=True)
class RateClimatology:
    """Climatology for a yes/no outcome (e.g. a usable window): rate per (site, month)."""

    column: str
    strength: float = 20.0
    by_site: pd.Series | None = None
    overall: float = 0.5

    def fit(self, table: pd.DataFrame) -> RateClimatology:
        known = table.dropna(subset=[self.column])
        self.overall = float(known[self.column].mean())
        grouped = known.groupby([known["site_id"].astype(str), known["time"].dt.month])[
            self.column
        ].agg(["sum", "count"])
        self.by_site = (grouped["sum"] + self.strength * self.overall) / (
            grouped["count"] + self.strength
        )
        return self

    def predict(self, table: pd.DataFrame) -> np.ndarray:
        if self.by_site is None:
            raise RuntimeError("RateClimatology.fit must be called first")
        keys = pd.MultiIndex.from_arrays([table["site_id"].astype(str), table["time"].dt.month])
        return self.by_site.reindex(keys).fillna(self.overall).to_numpy()
