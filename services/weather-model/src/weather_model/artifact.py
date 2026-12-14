"""The packaged model: what training writes and what the weather API loads.

<model dir>/
  model_card.json     version, inputs, label rule, data used, test scores, known limits
  hourly.lgb.txt      LightGBM: P(clear / thin_high / blocked) per hour
  window.lgb.txt      LightGBM: P(next `window_hours` hours all usable)
  calibration.json    isotonic maps for both
  metrics.json        full evaluation (baselines, slices, ablation); report only

Everything is text/JSON: no pickle (loading a pickle runs code), readable in a diff.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd

from weather_model.calibration import ClassCalibrator, IsotonicMap
from weather_model.features import prepare_features, window_features
from weather_model.labels import CLASS_NAMES
from weather_model.models import matrix

log = logging.getLogger(__name__)

ARTIFACT_FORMAT = 1
PROB_COLUMNS: tuple[str, ...] = tuple(f"p_{c}" for c in CLASS_NAMES)  # p_clear, ...
WINDOW_COLUMN = "p_window"


class ArtifactError(Exception):
    """The model directory is missing, incomplete or from an incompatible version."""


@dataclass(slots=True)
class CloudModel:
    hourly: lgb.Booster
    hourly_calibrator: ClassCalibrator
    window: lgb.Booster
    window_calibrator: IsotonicMap
    card: dict[str, Any]

    @property
    def version(self) -> str:
        return str(self.card["version"])

    @property
    def hourly_features(self) -> list[str]:
        return list(self.card["features"]["hourly"])

    @property
    def window_features(self) -> list[str]:
        return list(self.card["features"]["window"])

    @property
    def window_hours(self) -> int:
        return int(self.card["labels"]["window_hours"])

    def predict(self, table: pd.DataFrame) -> pd.DataFrame:
        """Rows from `weather_dataset.dataset.build_features` -> calibrated probabilities.

        Returns p_clear, p_thin_high, p_blocked (sum to 1) and p_window, aligned to
        table.index. p_window for an hour covers that hour and the next window_hours - 1;
        callers should only use it where all those hours are dark.
        """
        prepared = prepare_features(table)
        missing = sorted(set(self.hourly_features) - set(prepared.columns))
        if missing:
            log.warning("Inputs missing, treated as unknown: %s", ", ".join(missing))

        raw = self.hourly.predict(matrix(prepared, self.hourly_features))
        probs = self.hourly_calibrator.apply(np.atleast_2d(raw))

        with_window = pd.concat([prepared, window_features(prepared, self.window_hours)], axis=1)
        p_window = self.window_calibrator.apply(
            self.window.predict(matrix(with_window, self.window_features))
        )
        out = pd.DataFrame(probs, columns=list(PROB_COLUMNS), index=table.index)
        out[WINDOW_COLUMN] = p_window
        return out

    def save(self, directory: Path) -> Path:
        directory.mkdir(parents=True, exist_ok=True)
        _save_booster(self.hourly, directory / "hourly.lgb.txt")
        _save_booster(self.window, directory / "window.lgb.txt")
        write_json(directory / "calibration.json", {
            "hourly": self.hourly_calibrator.to_dict(),
            "window": self.window_calibrator.to_dict(),
        })
        write_json(directory / "model_card.json", {"format": ARTIFACT_FORMAT, **self.card})
        return directory

    @classmethod
    def load(cls, directory: Path) -> CloudModel:
        directory = Path(directory)
        try:
            card = json.loads((directory / "model_card.json").read_text(encoding="utf-8"))
            cal = json.loads((directory / "calibration.json").read_text(encoding="utf-8"))
            hourly = _load_booster(directory / "hourly.lgb.txt")
            window = _load_booster(directory / "window.lgb.txt")
        except (OSError, ValueError, lgb.basic.LightGBMError) as exc:
            raise ArtifactError(f"Cannot load model from {directory}: {exc}") from exc
        if card.get("format") != ARTIFACT_FORMAT:
            raise ArtifactError(
                f"Model format {card.get('format')} is not supported (expected {ARTIFACT_FORMAT})"
            )
        if hourly.feature_name() != card["features"]["hourly"]:
            raise ArtifactError("hourly.lgb.txt does not match the inputs in model_card.json")
        return cls(
            hourly=hourly,
            hourly_calibrator=ClassCalibrator.from_dict(cal["hourly"]),
            window=window,
            window_calibrator=IsotonicMap.from_dict(cal["window"]),
            card=card,
        )


def _save_booster(booster: lgb.Booster, path: Path) -> None:
    """Write the model text with Unix line endings on every OS.

    LightGBM cannot read its own text format back if the lines end in CRLF (Windows), which
    can happen through editors, copying, or git's autocrlf. Writing it ourselves avoids that.
    """
    with open(path, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(booster.model_to_string())


def _load_booster(path: Path) -> lgb.Booster:
    """Read a model file, accepting CRLF line endings (converted to LF before parsing)."""
    text = path.read_text(encoding="utf-8").replace("\r\n", "\n")
    return lgb.Booster(model_str=text)


def write_json(path: Path, data: Any) -> None:
    """Strict JSON (NaN -> null) so any language, including the app, can read it."""
    text = json.dumps(_clean(data), indent=2, default=_json_default, allow_nan=False)
    path.write_text(text + "\n", encoding="utf-8")


def _clean(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: _clean(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [_clean(v) for v in value]
    if isinstance(value, float | np.floating) and not np.isfinite(value):
        return None
    return value


def _json_default(value: Any) -> Any:
    if isinstance(value, np.integer):
        return int(value)
    if isinstance(value, np.floating):
        return None if np.isnan(value) else float(value)
    if isinstance(value, (pd.Timestamp, np.datetime64)):
        return str(value)
    raise TypeError(f"not JSON serialisable: {type(value).__name__}")
