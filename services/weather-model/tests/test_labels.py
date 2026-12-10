import numpy as np
import pandas as pd
import pytest

from weather_model.config import LabelConfig
from weather_model.labels import SkyClass, add_labels, sky_class, window_label


@pytest.mark.parametrize(("low", "mid", "high", "expected"), [
    (0, 0, 0, SkyClass.CLEAR),
    (10, 9.9, 19.9, SkyClass.CLEAR),
    (10, 9.9, 20, SkyClass.THIN_HIGH),      # boundary: high >= 20 is thin-high
    (5, 5, 100, SkyClass.THIN_HIGH),
    (10, 10, 0, SkyClass.BLOCKED),          # boundary: low + mid >= 20 is blocked
    (0, 60, 0, SkyClass.BLOCKED),
    (30, np.nan, 0, np.nan),                # can't tell without mid
    (30, 0, np.nan, SkyClass.BLOCKED),      # blocked is known without high
    (0, 0, np.nan, np.nan),                 # clear vs thin needs high
])
def test_sky_class_rule(low, mid, high, expected):
    got = sky_class([low], [mid], [high])[0]
    if np.isnan(expected):
        assert np.isnan(got)
    else:
        assert got == expected


def test_thresholds_are_configurable():
    cfg = LabelConfig(blocked_pct=50, thin_high_pct=50)
    assert sky_class([20], [10], [40], cfg)[0] == SkyClass.CLEAR


def _night(classes, start="2025-01-01T18:00"):
    times = pd.date_range(start, periods=len(classes), freq="h", tz="UTC")
    return pd.DataFrame({"site_id": "a", "time": times, "sky_class": classes})


def test_window_label_needs_all_hours_usable():
    t = _night([0, 1, 0, 2, 0, 0])
    np.testing.assert_array_equal(window_label(t, 3)[:4], [1, 0, 0, 0])


def test_window_label_unknown_past_end_of_night_and_across_gaps():
    a = _night([0, 0, 0])
    b = _night([0, 0, 0], start="2025-01-02T18:00")  # next night: not contiguous
    got = window_label(pd.concat([a, b], ignore_index=True), 3)
    assert got[0] == 1 and np.isnan(got[1]) and np.isnan(got[2]) and got[3] == 1


def test_known_blocked_hour_settles_window_even_with_missing_hours():
    t = _night([0, 2])
    assert window_label(t, 3)[0] == 0


def test_add_labels_requires_layers():
    with pytest.raises(ValueError, match="low/mid/high"):
        add_labels(pd.DataFrame({"site_id": ["a"], "time": [pd.Timestamp(0, tz="UTC")]}))


def test_add_labels_on_dataset(dataset):
    table = add_labels(dataset)
    assert set(table["sky_class"].unique()) <= {0, 1, 2}
    assert table["sky_class"].nunique() == 3
    assert set(table["window_usable"].dropna().unique()) <= {0.0, 1.0}
