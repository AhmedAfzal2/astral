"""Isotonic calibration, stored as plain numbers so it needs no pickle to load.

"70% clear" should mean clear on about 7 of 10 such nights. Isotonic regression learns a
monotone mapping raw -> calibrated on the validation set. sklearn's fitted model is a
piecewise-linear curve through (x_thresholds, y_thresholds), clipped at both ends; `np.interp`
reproduces it exactly, so the JSON is all the API needs.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
from sklearn.isotonic import IsotonicRegression


@dataclass(frozen=True, slots=True)
class IsotonicMap:
    x: tuple[float, ...]
    y: tuple[float, ...]

    @classmethod
    def fit(cls, p: np.ndarray, outcome: np.ndarray) -> IsotonicMap:
        iso = IsotonicRegression(y_min=0.0, y_max=1.0, out_of_bounds="clip")
        iso.fit(np.asarray(p, float), np.asarray(outcome, float))
        return cls(tuple(map(float, iso.X_thresholds_)), tuple(map(float, iso.y_thresholds_)))

    @classmethod
    def identity(cls) -> IsotonicMap:
        return cls((0.0, 1.0), (0.0, 1.0))

    def apply(self, p: np.ndarray) -> np.ndarray:
        return np.interp(np.asarray(p, float), self.x, self.y)

    def to_dict(self) -> dict[str, Any]:
        return {"x": list(self.x), "y": list(self.y)}

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> IsotonicMap:
        if len(d["x"]) != len(d["y"]) or len(d["x"]) < 1:
            raise ValueError("invalid isotonic map")
        return cls(tuple(map(float, d["x"])), tuple(map(float, d["y"])))


@dataclass(frozen=True, slots=True)
class ClassCalibrator:
    """One isotonic map per class (one-vs-rest), then rows renormalised to sum to 1."""

    maps: tuple[IsotonicMap, ...]

    @classmethod
    def fit(cls, probs: np.ndarray, y: np.ndarray) -> ClassCalibrator:
        y = np.asarray(y, dtype=int)
        return cls(tuple(IsotonicMap.fit(probs[:, k], y == k) for k in range(probs.shape[1])))

    def apply(self, probs: np.ndarray) -> np.ndarray:
        cal = np.column_stack([m.apply(probs[:, k]) for k, m in enumerate(self.maps)])
        total = cal.sum(axis=1, keepdims=True)
        # All maps at zero can happen at the extremes; keep the raw row then.
        return np.where(total > 0, cal / np.where(total > 0, total, 1.0), probs)

    def to_dict(self) -> dict[str, Any]:
        return {"maps": [m.to_dict() for m in self.maps]}

    @classmethod
    def from_dict(cls, d: dict[str, Any]) -> ClassCalibrator:
        return cls(tuple(IsotonicMap.from_dict(m) for m in d["maps"]))
