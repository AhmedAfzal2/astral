"""Score forecasts on the test period, overall and per slice (region, season)."""

from __future__ import annotations

from collections.abc import Mapping

import numpy as np

from weather_model import metrics
from weather_model.labels import SkyClass

REFERENCE = "climatology"


def score_classes(y: np.ndarray, probs: np.ndarray, reference: np.ndarray) -> dict[str, float]:
    """Metrics for a 3-class forecast. `reference` = climatology probabilities, same rows."""
    usable = y != SkyClass.BLOCKED
    p_usable = 1.0 - probs[:, SkyClass.BLOCKED]
    brier = metrics.brier_multiclass(y, probs)
    return {
        "n": int(len(y)),
        "brier": brier,
        "brier_skill": metrics.skill(brier, metrics.brier_multiclass(y, reference)),
        "log_loss": metrics.log_loss(y, probs),
        "accuracy": float(np.mean(probs.argmax(axis=1) == y)),
        "auc_clear": metrics.auc(y == SkyClass.CLEAR, probs[:, SkyClass.CLEAR]),
        "auc_usable": metrics.auc(usable, p_usable),
        "brier_usable": metrics.brier_binary(usable, p_usable),
        "observed_clear_rate": float(np.mean(y == SkyClass.CLEAR)),
        "observed_usable_rate": float(np.mean(usable)),
    }


def score_binary(y: np.ndarray, p: np.ndarray, reference: np.ndarray) -> dict[str, float]:
    brier = metrics.brier_binary(y, p)
    return {
        "n": int(len(y)),
        "brier": brier,
        "brier_skill": metrics.skill(brier, metrics.brier_binary(y, reference)),
        "auc": metrics.auc(y, p),
        "observed_rate": float(np.mean(y)),
        "mean_predicted": float(np.mean(p)),
    }


def scoreboard(
    y: np.ndarray,
    forecasts: Mapping[str, np.ndarray],
    slices: Mapping[str, np.ndarray],
    *,
    binary: bool = False,
    min_rows: int = 200,
) -> dict[str, object]:
    """{"overall": {model: scores}, "<slice>": {value: {model: scores}}}.

    `forecasts` must include REFERENCE. Slice values with fewer than `min_rows` rows are
    skipped: their scores would be mostly noise.
    """
    if REFERENCE not in forecasts:
        raise ValueError(f"forecasts must include {REFERENCE!r}")
    score = score_binary if binary else score_classes

    def board(mask: np.ndarray) -> dict[str, dict[str, float]]:
        ref = forecasts[REFERENCE][mask]
        return {name: score(y[mask], p[mask], ref) for name, p in forecasts.items()}

    result: dict[str, object] = {"overall": board(np.ones(len(y), dtype=bool))}
    for slice_name, values in slices.items():
        result[f"by_{slice_name}"] = {
            str(v): board(values == v)
            for v in sorted(np.unique(values))
            if (values == v).sum() >= min_rows
        }
    return result
