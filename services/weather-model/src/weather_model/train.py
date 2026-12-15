"""The training pipeline: dataset table in, packaged model + full evaluation out.

Steps (each one is a function below, so tests can run them on small synthetic data):
  1. labels      3 sky classes + usable-window label from ERA5 layers
  2. split       by date: train / validate / test
  3. baselines   climatology, each raw weather model, model vote
  4. models      logistic regression, LightGBM (hourly + window), isotonic calibration
  5. evaluate    test period only; by region and season; window model vs naive product
  6. ablation    LightGBM retrained without ECMWF inputs (ERA5 labels come from ECMWF)
  7. leave-one-region-out (optional): train without a region, test on it
"""

from __future__ import annotations

import logging
from collections.abc import Sequence
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

import lightgbm as lgb
import numpy as np
import pandas as pd
import sklearn
from weather_dataset.dataset import add_model_aggregates

from weather_model import __version__
from weather_model.artifact import PROB_COLUMNS, CloudModel
from weather_model.baselines import (
    Climatology,
    RateClimatology,
    available_models,
    model_vote,
    raw_model,
    season_name,
)
from weather_model.calibration import ClassCalibrator, IsotonicMap
from weather_model.config import TrainConfig
from weather_model.evaluate import REFERENCE, score_classes, scoreboard
from weather_model.features import prepare_features, select_feature_columns, window_features
from weather_model.labels import SkyClass, add_labels, shift_hours
from weather_model.metrics import reliability
from weather_model.models import (
    fit_lightgbm,
    fit_logistic,
    matrix,
    mean_abs_contributions,
    predict_lightgbm,
)
from weather_model.split import Split, time_split

log = logging.getLogger(__name__)

ABLATION_MODEL_PREFIX = "ecmwf"
LIMITATIONS = (
    "Labels are ERA5 reanalysis, itself a model made by ECMWF: inputs from ECMWF look "
    "better than they are (see the without-ECMWF ablation).",
    "Archived forecasts are short-lead (first hours of each run); day-ahead forecasts "
    "are less accurate than these scores suggest until training uses Previous Runs data.",
    "ERA5 cells are ~25 km: local mountain and valley cloud is smoothed out.",
    "Only cloud is learned. Moon, darkness, seeing, transparency and dew are rated "
    "separately and are not part of these probabilities.",
)


@dataclass(slots=True)
class HourlyFit:
    booster: lgb.Booster
    calibrator: ClassCalibrator
    columns: list[str]

    def predict(self, table: pd.DataFrame, calibrated: bool = True) -> np.ndarray:
        raw = predict_lightgbm(self.booster, matrix(table, self.columns))
        return self.calibrator.apply(raw) if calibrated else raw


@dataclass(slots=True)
class TrainingResult:
    model: CloudModel
    metrics: dict[str, Any]
    test_predictions: pd.DataFrame = field(repr=False)


def prepare_table(dataset: pd.DataFrame, config: TrainConfig) -> pd.DataFrame:
    """Dataset rows -> labelled rows with derived and window features."""
    table = add_labels(prepare_features(dataset), config.labels)
    if table.duplicated(["site_id", "time"]).any():
        raise ValueError("Dataset has duplicate (site_id, time) rows")
    return pd.concat([table, window_features(table, config.labels.window_hours)], axis=1)


def feature_sets(
    table: pd.DataFrame, config: TrainConfig, drop_models: Sequence[str] = ()
) -> tuple[list[str], list[str]]:
    """(hourly inputs, window inputs). Window model sees hourly inputs + window summaries."""
    all_cols = select_feature_columns(table, config.excluded_features, drop_models)
    hourly = [c for c in all_cols if not c.startswith("win_")]
    window = hourly + [c for c in all_cols if c.startswith("win_")]
    return hourly, window


def fit_hourly(split: Split, columns: list[str], config: TrainConfig) -> HourlyFit:
    booster = fit_lightgbm(
        matrix(split.train, columns), split.train["sky_class"].to_numpy(),
        matrix(split.val, columns), split.val["sky_class"].to_numpy(),
        binary=False, feature_names=columns, config=config,
    )
    raw_val = predict_lightgbm(booster, matrix(split.val, columns))
    calibrator = ClassCalibrator.fit(raw_val, split.val["sky_class"].to_numpy())
    return HourlyFit(booster, calibrator, columns)


def fit_window(
    split: Split, columns: list[str], config: TrainConfig
) -> tuple[lgb.Booster, IsotonicMap]:
    train = split.train.dropna(subset=["window_usable"])
    val = split.val.dropna(subset=["window_usable"])
    booster = fit_lightgbm(
        matrix(train, columns), train["window_usable"].to_numpy(),
        matrix(val, columns), val["window_usable"].to_numpy(),
        binary=True, feature_names=columns, config=config,
    )
    raw_val = predict_lightgbm(booster, matrix(val, columns))
    return booster, IsotonicMap.fit(raw_val, val["window_usable"].to_numpy())


def train_and_evaluate(
    dataset: pd.DataFrame,
    config: TrainConfig | None = None,
    *,
    version: str = "dev",
    ablation: bool = True,
    leave_one_region_out: bool = False,
    dataset_info: dict[str, Any] | None = None,
) -> TrainingResult:
    config = config or TrainConfig()
    table = prepare_table(dataset, config)
    hourly_cols, window_cols = feature_sets(table, config)
    split = time_split(table, config.split)
    log.info("Split: %s", split.describe())
    test, y_test = split.test, split.test["sky_class"].to_numpy()

    # --- baselines -------------------------------------------------------------------
    clim = Climatology().fit(split.train)
    clim_val, clim_test = clim.predict(split.val), clim.predict(test)
    weather_models = available_models(table)
    raw_val = {m: raw_model(split.val, m, config.labels, clim_val) for m in weather_models}
    best_raw = min(
        weather_models,
        key=lambda m: score_classes(split.val["sky_class"].to_numpy(), raw_val[m],
                                    clim_val)["brier"],
    ) if weather_models else None

    forecasts: dict[str, np.ndarray] = {REFERENCE: clim_test}
    for m in weather_models:
        forecasts[f"raw_{m}"] = raw_model(test, m, config.labels, clim_test)
    if weather_models:
        forecasts["model_vote"] = model_vote(test, weather_models, config.labels, clim_test)

    # --- models ----------------------------------------------------------------------
    log.info("Fitting logistic regression on %d inputs", len(hourly_cols))
    logistic = fit_logistic(
        matrix(split.train, hourly_cols), split.train["sky_class"].to_numpy(), config
    )
    forecasts["logistic"] = logistic.predict_proba(matrix(test, hourly_cols))

    log.info("Fitting LightGBM (hourly)")
    hourly = fit_hourly(split, hourly_cols, config)
    forecasts["lightgbm_uncalibrated"] = hourly.predict(test, calibrated=False)
    forecasts["lightgbm"] = hourly.predict(test)

    log.info("Fitting LightGBM (window)")
    window_booster, window_cal = fit_window(split, window_cols, config)

    # --- evaluate --------------------------------------------------------------------
    slices = {
        "region": test["region"].astype(str).to_numpy(),
        "season": season_name(test["time"], test["lat"]),
    }
    hourly_scores = scoreboard(y_test, forecasts, slices)
    window_scores, test_out = _evaluate_window(
        split, hourly, window_booster, window_cal, window_cols, config
    )

    report: dict[str, Any] = {
        "hourly": hourly_scores,
        "window": window_scores,
        "best_raw_model_on_validation": best_raw,
        "reliability": _reliability(y_test, forecasts, best_raw),
        "top_inputs": mean_abs_contributions(
            hourly.booster, matrix(test.sample(min(len(test), 5000), random_state=config.seed),
                                   hourly_cols), hourly_cols),
    }
    if ablation:
        report["ablation_without_ecmwf"] = _ablation_without_ecmwf(dataset, config, split)
    if leave_one_region_out:
        report["leave_one_region_out"] = _leave_one_region_out(table, config, hourly_cols)

    card = {
        "name": "astral-cloud",
        "version": version,
        "created_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "trainer_version": __version__,
        "libraries": {"lightgbm": lgb.__version__, "scikit-learn": sklearn.__version__,
                      "pandas": pd.__version__, "numpy": np.__version__},
        "labels": {**config.to_dict()["labels"], "classes": [c.name.lower() for c in SkyClass]},
        "split": {**config.to_dict()["split"], **split.describe()},
        "features": {"hourly": hourly_cols, "window": window_cols},
        "best_iteration": {"hourly": hourly.booster.best_iteration,
                           "window": window_booster.best_iteration},
        "dataset": dataset_info or {},
        "test_summary": _summary(hourly_scores, window_scores, best_raw),
        "limitations": list(LIMITATIONS),
    }
    model = CloudModel(hourly.booster, hourly.calibrator, window_booster, window_cal, card)
    return TrainingResult(model=model, metrics=report, test_predictions=test_out)


def _evaluate_window(
    split: Split,
    hourly: HourlyFit,
    booster: lgb.Booster,
    calibrator: IsotonicMap,
    columns: list[str],
    config: TrainConfig,
) -> tuple[dict[str, Any], pd.DataFrame]:
    """Window model vs climatology vs the naive 'multiply the hours' estimate."""
    test = split.test.copy()
    probs = hourly.predict(test)
    for i, col in enumerate(PROB_COLUMNS):
        test[col] = probs[:, i]
    test["p_usable"] = 1.0 - test["p_blocked"]
    test["p_window"] = calibrator.apply(predict_lightgbm(booster, matrix(test, columns)))

    hours = config.labels.window_hours
    test["p_window_naive"] = np.prod(
        np.column_stack([shift_hours(test, "p_usable", k) for k in range(hours)]), axis=1
    )
    known = test.dropna(subset=["window_usable", "p_window_naive"])
    y = known["window_usable"].to_numpy()
    clim = RateClimatology("window_usable").fit(split.train).predict(known)
    forecasts = {
        REFERENCE: clim,
        "naive_product_of_hours": known["p_window_naive"].to_numpy(),
        "lightgbm_window": known["p_window"].to_numpy(),
    }
    slices = {"region": known["region"].astype(str).to_numpy()}
    scores = scoreboard(y, forecasts, slices, binary=True)
    scores["reliability"] = {
        name: _rel(y, p) for name, p in forecasts.items() if name != REFERENCE
    }
    keep = ["site_id", "time", "region", "sky_class", "window_usable", *PROB_COLUMNS,
            "p_window", "p_window_naive"]
    return scores, test[keep]


def _rel(y: np.ndarray, p: np.ndarray) -> list[dict[str, float]]:
    return reliability(y, p)


def _reliability(
    y: np.ndarray, forecasts: dict[str, np.ndarray], best_raw: str | None
) -> dict[str, Any]:
    """Reliability curves for P(clear) and P(usable): LightGBM before/after calibration."""
    names = ["lightgbm", "lightgbm_uncalibrated", "logistic"]
    if best_raw:
        names.append(f"raw_{best_raw}")
    out: dict[str, Any] = {"clear": {}, "usable": {}}
    for name in names:
        p = forecasts[name]
        out["clear"][name] = _rel(y == SkyClass.CLEAR, p[:, SkyClass.CLEAR])
        out["usable"][name] = _rel(y != SkyClass.BLOCKED, 1 - p[:, SkyClass.BLOCKED])
    return out


def _ablation_without_ecmwf(
    dataset: pd.DataFrame, config: TrainConfig, full_split: Split
) -> dict[str, Any]:
    """Retrain with every ECMWF input removed, aggregates recomputed from the other models."""
    models = [m for m in available_models(dataset) if not m.startswith(ABLATION_MODEL_PREFIX)]
    dropped = [m for m in available_models(dataset) if m.startswith(ABLATION_MODEL_PREFIX)]
    if not dropped or not models:
        return {"skipped": "no ECMWF inputs in the dataset"}
    log.info("Ablation: retraining without %s", ", ".join(dropped))
    reduced = add_model_aggregates(dataset, models=models)
    table = prepare_table(reduced, config)
    hourly_cols, _ = feature_sets(table, config, drop_models=dropped)
    split = time_split(table, config.split)
    fit = fit_hourly(split, hourly_cols, config)
    y = split.test["sky_class"].to_numpy()
    clim = Climatology().fit(split.train).predict(split.test)
    return {
        "dropped_models": dropped,
        "scores": {
            REFERENCE: score_classes(y, clim, clim),
            "lightgbm_without_ecmwf": score_classes(y, fit.predict(split.test), clim),
        },
        "note": "Compare with hourly.overall.lightgbm. A large drop means part of the "
                "full model's skill comes from sharing ECMWF's view with the ERA5 labels.",
    }


def _leave_one_region_out(
    table: pd.DataFrame, config: TrainConfig, columns: list[str], min_test_rows: int = 500
) -> dict[str, Any]:
    """For each region: train without it, test on its test-period rows (a new-country test)."""
    full = time_split(table, config.split)
    out: dict[str, Any] = {}
    for region in sorted(full.test["region"].astype(str).unique()):
        held = full.test[full.test["region"] == region]
        if len(held) < min_test_rows:
            continue
        log.info("Leave-one-region-out: %s", region)
        part = Split(*(p[p["region"] != region].reset_index(drop=True)
                       for p in (full.train, full.val, full.test)))
        fit = fit_hourly(part, columns, config)
        clim = Climatology().fit(part.train).predict(held)  # unseen sites -> worldwide rate
        y = held["sky_class"].to_numpy()
        out[region] = {
            REFERENCE: score_classes(y, clim, clim),
            "model_vote": score_classes(
                y, model_vote(held, available_models(held), config.labels, clim), clim),
            "lightgbm_trained_without_region": score_classes(y, fit.predict(held), clim),
        }
    return out


def _summary(hourly: dict[str, Any], window: dict[str, Any], best_raw: str | None):
    overall = hourly["overall"]
    pick = ["n", "brier", "brier_skill", "auc_clear", "auc_usable"]
    summary = {name: {k: overall[name][k] for k in pick}
               for name in ("lightgbm", "logistic", "model_vote", REFERENCE) if name in overall}
    if best_raw:
        summary[f"raw_{best_raw}"] = {k: overall[f"raw_{best_raw}"][k] for k in pick}
    summary["window"] = {k: window["overall"]["lightgbm_window"][k]
                         for k in ("n", "brier", "brier_skill", "auc")}
    return summary


__all__ = ["TrainingResult", "prepare_table", "train_and_evaluate"]
