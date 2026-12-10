"""Every tunable number of the training pipeline, in one place (no magic numbers elsewhere)."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from datetime import date
from typing import Any


@dataclass(frozen=True, slots=True)
class LabelConfig:
    """How ERA5 cloud layers become a sky class (approved 2026-12-03).

    clear      low + mid <  blocked_pct  and  high <  thin_high_pct
    thin_high  low + mid <  blocked_pct  and  high >= thin_high_pct   (imageable, dimmer)
    blocked    low + mid >= blocked_pct                                (not usable)
    """

    blocked_pct: float = 20.0
    thin_high_pct: float = 20.0
    #: A "usable window" = this many consecutive dark hours, none of them blocked.
    window_hours: int = 3

    def __post_init__(self) -> None:
        if not 0 < self.blocked_pct <= 100 or not 0 < self.thin_high_pct <= 100:
            raise ValueError("label thresholds must be in (0, 100]")
        if not 1 <= self.window_hours <= 6:
            raise ValueError("window_hours must be between 1 and 6")


@dataclass(frozen=True, slots=True)
class SplitConfig:
    """Split by date, never randomly: neighbouring hours are near-copies of each other.

    train: time < val_start   validate: val_start <= time < test_start   test: >= test_start
    """

    val_start: date = date(2025, 7, 1)
    test_start: date = date(2026, 1, 1)

    def __post_init__(self) -> None:
        if self.val_start >= self.test_start:
            raise ValueError("val_start must be before test_start")


def default_lgbm_params() -> dict[str, Any]:
    # Conservative settings: lots of rows, noisy labels -> shallow-ish trees, big leaves.
    return {
        "learning_rate": 0.05,
        "num_leaves": 31,
        "min_data_in_leaf": 200,
        "feature_fraction": 0.8,
        "bagging_fraction": 0.8,
        "bagging_freq": 1,
        "lambda_l2": 1.0,
        "verbosity": -1,
        "deterministic": True,
        "force_row_wise": True,
    }


@dataclass(frozen=True, slots=True)
class TrainConfig:
    labels: LabelConfig = field(default_factory=LabelConfig)
    split: SplitConfig = field(default_factory=SplitConfig)
    seed: int = 42
    max_boost_rounds: int = 2000
    early_stopping_rounds: int = 50
    lgbm_params: dict[str, Any] = field(default_factory=default_lgbm_params)
    #: Columns never used as inputs. `lon` and `hour_utc` would let the model memorise the
    #: 41 training sites (together they identify a site), which hurts new locations. Local
    #: solar time, latitude and elevation carry the useful part of that information.
    excluded_features: tuple[str, ...] = ("lon", "hour_utc")

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["split"] = {k: v.isoformat() for k, v in d["split"].items()}
        return d
