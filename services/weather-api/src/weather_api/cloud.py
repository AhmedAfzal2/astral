"""Cloud probabilities per hour: the trained model, or simple rules if it can't be used.

The model receives inputs built by `weather_dataset.dataset.build_features`, the same
function that built its training table, so live inputs mean exactly what they meant in
training.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import pandas as pd
from weather_dataset.dataset import build_features
from weather_logger.models import Location
from weather_model.artifact import PROB_COLUMNS, WINDOW_COLUMN, ArtifactError, CloudModel
from weather_model.baselines import available_models, model_vote
from weather_model.config import LabelConfig
from weather_model.labels import SkyClass, shift_hours

log = logging.getLogger(__name__)

#: Rules fallback: model votes are 0/25/50/75/100%; keep a little doubt in them.
VOTE_SHRINK = 0.2


@dataclass(frozen=True, slots=True)
class CloudResult:
    probs: pd.DataFrame          # index = UTC time; p_clear, p_thin_high, p_blocked, p_window
    features: pd.DataFrame       # index = UTC time; the model inputs (for "compare sources")
    method: str                  # "model" or "rules"
    model_version: str | None
    window_hours: int


class CloudPredictor:
    def __init__(self, model: CloudModel | None, fallback_window_hours: int = 3) -> None:
        self.model = model
        self._fallback_window = fallback_window_hours

    @classmethod
    def from_path(cls, path: Path | None, fallback_window_hours: int = 3) -> CloudPredictor:
        if path is None:
            log.warning("No trained model configured: using rules only")
            return cls(None, fallback_window_hours)
        try:
            model = CloudModel.load(path)
        except ArtifactError as exc:
            log.error("Model not loaded, using rules only: %s", exc)
            return cls(None, fallback_window_hours)
        log.info("Loaded cloud model %s from %s", model.version, path)
        return cls(model, fallback_window_hours)

    @property
    def window_hours(self) -> int:
        return self.model.window_hours if self.model else self._fallback_window

    def predict(self, forecast: pd.DataFrame, lat: float, lon: float) -> CloudResult:
        site = Location(id="request", name="request", lat=lat, lon=lon)
        features = (build_features(forecast.assign(site_id=site.id), [site])
                    .sort_values("time").reset_index(drop=True))
        if self.model is not None:
            try:
                probs = self.model.predict(features)
                return self._result(features, probs, "model", self.model.version)
            except Exception:  # never fail the request because of the model; say so instead
                log.exception("Cloud model failed; falling back to rules")
        return self._result(features, self._rules(features), "rules", None)

    def _rules(self, features: pd.DataFrame) -> pd.DataFrame:
        """Vote of the weather models' own layers, then the naive window product."""
        uniform = np.full((len(features), len(SkyClass)), 1 / len(SkyClass))
        votes = model_vote(features, available_models(features), LabelConfig(), uniform)
        probs = (1 - VOTE_SHRINK) * votes + VOTE_SHRINK * uniform
        out = pd.DataFrame(probs, columns=list(PROB_COLUMNS), index=features.index)
        usable = features[["site_id", "time"]].assign(p_usable=1 - out["p_blocked"])
        out[WINDOW_COLUMN] = np.prod(
            np.column_stack([shift_hours(usable, "p_usable", k)
                             for k in range(self._fallback_window)]), axis=1)
        return out

    def _result(self, features, probs, method, version) -> CloudResult:
        index = pd.DatetimeIndex(features["time"])
        return CloudResult(probs.set_axis(index), features.set_index("time"), method, version,
                           self.window_hours)
