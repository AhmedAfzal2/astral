from datetime import date

import numpy as np
import pandas as pd
import pytest

from weather_model.baselines import (
    Climatology,
    available_models,
    model_vote,
    raw_model,
    season_month,
)
from weather_model.config import LabelConfig, SplitConfig
from weather_model.features import prepare_features, select_feature_columns, window_features
from weather_model.labels import add_labels
from weather_model.split import time_split


@pytest.fixture(scope="module")
def table(dataset):
    return add_labels(prepare_features(dataset))


def test_season_month_flips_south_of_equator():
    t = pd.Series(pd.to_datetime(["2025-01-15", "2025-07-15"], utc=True))
    np.testing.assert_array_equal(season_month(t, pd.Series([30.0, 30.0])), [1, 7])
    np.testing.assert_array_equal(season_month(t, pd.Series([-30.0, -30.0])), [7, 1])


def test_climatology_sums_to_one_and_handles_new_sites(table):
    clim = Climatology().fit(table)
    p = clim.predict(table)
    np.testing.assert_allclose(p.sum(axis=1), 1.0)
    new = table.head(5).assign(site_id="never_seen")
    np.testing.assert_allclose(clim.predict(new).sum(axis=1), 1.0)


def test_raw_model_and_vote(table):
    models = available_models(table)
    assert models == sorted(["ecmwf_ifs025", "gfs_seamless", "icon_seamless", "gem_seamless"])
    fallback = np.full((len(table), 3), 1 / 3)
    raw = raw_model(table, "ecmwf_ifs025", LabelConfig(), fallback)
    assert set(np.unique(raw)) <= {0.0, 1.0}
    vote = model_vote(table, models, LabelConfig(), fallback)
    np.testing.assert_allclose(vote.sum(axis=1), 1.0)
    assert set(np.unique(vote * 4)) <= {0.0, 1.0, 2.0, 3.0, 4.0}


def test_feature_selection_excludes_identity_and_labels(table):
    cols = select_feature_columns(table, excluded=("lon", "hour_utc"))
    assert "lon" not in cols and "hour_utc" not in cols
    assert not any(c.startswith("label_") for c in cols)
    assert {"sky_class", "window_usable", "is_clear", "site_id"}.isdisjoint(cols)
    assert {"obstructing__mean", "cloud_cover__spread", "lat", "solar_hour"} <= set(cols)
    no_ecmwf = select_feature_columns(table, drop_models=["ecmwf_ifs025"])
    assert not any(c.endswith("__ecmwf_ifs025") for c in no_ecmwf)


def test_window_features_do_not_cross_nights():
    times = pd.to_datetime(["2025-01-01T22:00", "2025-01-01T23:00", "2025-01-02T22:00"],
                           utc=True)
    t = pd.DataFrame({"site_id": "a", "time": times, "cloud_cover__mean": [10.0, 50.0, 90.0]})
    w = window_features(t, 3)
    assert w["win_max__cloud_cover__mean"].tolist() == [50.0, 50.0, 90.0]


def test_time_split_has_no_overlap(table):
    s = time_split(table, SplitConfig(val_start=date(2025, 7, 1), test_start=date(2025, 10, 1)))
    assert s.train["time"].max() < s.val["time"].min()
    assert s.val["time"].max() < s.test["time"].min()
    assert len(s.train) + len(s.val) + len(s.test) == len(table)


def test_time_split_rejects_dates_outside_data(table):
    with pytest.raises(ValueError, match="Empty test"):
        time_split(table, SplitConfig(val_start=date(2025, 7, 1), test_start=date(2030, 1, 1)))
