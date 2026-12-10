import json

import numpy as np
import pytest
from sklearn.isotonic import IsotonicRegression

from weather_model import metrics
from weather_model.calibration import ClassCalibrator, IsotonicMap


def test_isotonic_map_matches_sklearn_exactly():
    rng = np.random.default_rng(1)
    p = rng.uniform(0, 1, 2000)
    y = rng.uniform(0, 1, 2000) < p**2  # raw p is overconfident
    iso = IsotonicRegression(y_min=0, y_max=1, out_of_bounds="clip").fit(p, y)
    m = IsotonicMap.from_dict(json.loads(json.dumps(IsotonicMap.fit(p, y).to_dict())))
    grid = np.linspace(-0.2, 1.2, 500)  # includes out-of-range values
    np.testing.assert_allclose(m.apply(grid), iso.predict(grid), atol=1e-12)


def test_class_calibrator_rows_sum_to_one():
    rng = np.random.default_rng(2)
    raw = rng.dirichlet([1, 1, 1], 3000)
    y = np.array([rng.choice(3, p=r) for r in raw])
    cal = ClassCalibrator.from_dict(ClassCalibrator.fit(raw, y).to_dict())
    out = cal.apply(raw)
    np.testing.assert_allclose(out.sum(axis=1), 1.0)
    assert (out >= 0).all()


def test_brier_and_skill():
    y = np.array([0, 2])
    perfect = np.eye(3)[y]
    assert metrics.brier_multiclass(y, perfect) == 0
    uniform = np.full((2, 3), 1 / 3)
    assert metrics.brier_multiclass(y, uniform) == pytest.approx(2 / 3)
    assert metrics.skill(0.1, 0.2) == pytest.approx(0.5)


def test_auc_undefined_with_one_outcome():
    assert np.isnan(metrics.auc(np.ones(5), np.linspace(0, 1, 5)))


def test_reliability_bins():
    rows = metrics.reliability(np.array([0, 1, 1, 1]), np.array([0.05, 0.95, 0.9, 0.91]))
    assert [r["n"] for r in rows] == [1, 3]
    assert rows[1]["observed_rate"] == 1.0
