"""Model fitting. Thin wrappers so every model is trained the same way in every experiment."""

from __future__ import annotations

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline, make_pipeline
from sklearn.preprocessing import StandardScaler

from weather_model.config import TrainConfig
from weather_model.labels import SkyClass


def matrix(table: pd.DataFrame, columns: list[str]) -> np.ndarray:
    """Inputs in exactly `columns` order; columns the table lacks become NaN (LightGBM copes)."""
    return table.reindex(columns=columns).to_numpy(dtype=float)


def fit_lightgbm(
    x_train: np.ndarray,
    y_train: np.ndarray,
    x_val: np.ndarray,
    y_val: np.ndarray,
    *,
    binary: bool,
    feature_names: list[str],
    config: TrainConfig,
) -> lgb.Booster:
    """Gradient-boosted trees; the validation set decides when to stop adding trees."""
    params = {
        **config.lgbm_params,
        "seed": config.seed,
        **({"objective": "binary", "metric": "binary_logloss"} if binary else
           {"objective": "multiclass", "num_class": len(SkyClass),
            "metric": "multi_logloss"}),
    }
    train_set = lgb.Dataset(x_train, label=y_train, feature_name=feature_names,
                            free_raw_data=False)
    val_set = lgb.Dataset(x_val, label=y_val, reference=train_set)
    return lgb.train(
        params,
        train_set,
        num_boost_round=config.max_boost_rounds,
        valid_sets=[val_set],
        callbacks=[lgb.early_stopping(config.early_stopping_rounds, verbose=False)],
    )


def predict_lightgbm(booster: lgb.Booster, x: np.ndarray) -> np.ndarray:
    return booster.predict(x, num_iteration=booster.best_iteration or None)


def fit_logistic(x_train: np.ndarray, y_train: np.ndarray, config: TrainConfig) -> Pipeline:
    """Multinomial logistic regression: the simple, explainable comparison model.

    Missing values are filled with the training median plus a was-missing flag, since a
    missing weather model is itself information.
    """
    model = make_pipeline(
        SimpleImputer(strategy="median", add_indicator=True, keep_empty_features=True),
        StandardScaler(),
        LogisticRegression(max_iter=2000, C=1.0, random_state=config.seed),
    )
    return model.fit(x_train, y_train)


def mean_abs_contributions(
    booster: lgb.Booster, x: np.ndarray, feature_names: list[str], top: int = 20
) -> list[dict[str, float]]:
    """Which inputs matter most: mean |SHAP value| per feature (LightGBM computes these itself).

    For the multiclass model the contributions of the three classes are added up.
    """
    contrib = booster.predict(x, pred_contrib=True, num_iteration=booster.best_iteration or None)
    n_feat = len(feature_names)
    per_class = contrib.reshape(len(x), -1, n_feat + 1)[:, :, :n_feat]  # drop bias column
    importance = np.abs(per_class).sum(axis=1).mean(axis=0)
    order = np.argsort(importance)[::-1][:top]
    return [{"feature": feature_names[i], "mean_abs_shap": float(importance[i])} for i in order]
