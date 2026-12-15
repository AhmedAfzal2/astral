"""Scores for probability forecasts. All functions take plain arrays.

Brier score  mean squared error of the probabilities (0 = perfect; lower is better).
Skill        1 - score / score_of_reference (0 = no better than climatology, 1 = perfect).
"""

from __future__ import annotations

import numpy as np
from sklearn.metrics import roc_auc_score

EPS = 1e-3  # probability floor for log loss, so one overconfident miss can't dominate


def one_hot(y: np.ndarray, n_classes: int = 3) -> np.ndarray:
    out = np.zeros((len(y), n_classes))
    out[np.arange(len(y)), np.asarray(y, dtype=int)] = 1.0
    return out


def brier_multiclass(y: np.ndarray, probs: np.ndarray) -> float:
    """Sum over classes, mean over rows (range 0..2)."""
    return float(np.mean(np.sum((probs - one_hot(y, probs.shape[1])) ** 2, axis=1)))


def brier_binary(y: np.ndarray, p: np.ndarray) -> float:
    return float(np.mean((np.asarray(p, float) - np.asarray(y, float)) ** 2))


def log_loss(y: np.ndarray, probs: np.ndarray) -> float:
    p = np.clip(probs[np.arange(len(y)), np.asarray(y, dtype=int)], EPS, 1.0)
    return float(-np.mean(np.log(p)))


def skill(score: float, reference: float) -> float:
    return float("nan") if reference == 0 else float(1.0 - score / reference)


def auc(y: np.ndarray, p: np.ndarray) -> float:
    """ROC AUC; NaN when only one outcome occurs (AUC is undefined then)."""
    y = np.asarray(y)
    if len(np.unique(y)) < 2:
        return float("nan")
    return float(roc_auc_score(y, p))


def reliability(y: np.ndarray, p: np.ndarray, bins: int = 10) -> list[dict[str, float]]:
    """Per probability bin: how often the event really happened (the reliability diagram)."""
    y, p = np.asarray(y, float), np.asarray(p, float)
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges[1:-1]), 0, bins - 1)
    rows = []
    for b in range(bins):
        mask = idx == b
        if mask.any():
            rows.append({
                "bin_low": float(edges[b]),
                "bin_high": float(edges[b + 1]),
                "n": int(mask.sum()),
                "mean_predicted": float(p[mask].mean()),
                "observed_rate": float(y[mask].mean()),
            })
    return rows
