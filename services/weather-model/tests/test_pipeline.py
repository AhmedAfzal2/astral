"""End to end on synthetic data: training, evaluation, packaging, serving path, CLI."""

import json

import numpy as np
import pandas as pd
from weather_dataset.dataset import build_features

from tests.conftest import SITES
from weather_model.artifact import PROB_COLUMNS, CloudModel
from weather_model.cli import main


def test_lightgbm_beats_every_baseline(trained):
    overall = trained.metrics["hourly"]["overall"]
    lgbm = overall["lightgbm"]["brier"]
    for name, scores in overall.items():
        if name not in ("lightgbm", "lightgbm_uncalibrated"):
            assert lgbm < scores["brier"], name
    assert overall["lightgbm"]["brier_skill"] > 0.2


def test_window_model_beats_naive_product(trained):
    w = trained.metrics["window"]["overall"]
    assert w["lightgbm_window"]["brier"] < w["naive_product_of_hours"]["brier"]
    assert w["lightgbm_window"]["brier_skill"] > 0


def test_report_sections_present(trained):
    m = trained.metrics
    assert set(m["hourly"]["by_region"]) == {"pakistan", "south_america", "europe"}
    assert set(m["hourly"]["by_season"]) <= {"winter", "spring", "summer", "autumn"}
    assert m["ablation_without_ecmwf"]["dropped_models"] == ["ecmwf_ifs025"]
    assert set(m["leave_one_region_out"]) <= {"pakistan", "south_america", "europe"}
    assert m["top_inputs"] and "feature" in m["top_inputs"][0]


def test_saved_model_gives_identical_predictions(trained, dataset, tmp_path):
    trained.model.save(tmp_path / "m")
    loaded = CloudModel.load(tmp_path / "m")
    rows = dataset[dataset["time"] >= "2025-10-01"].head(500)
    pd.testing.assert_frame_equal(loaded.predict(rows), trained.model.predict(rows))
    assert loaded.version == "test"


def test_in_memory_predict_matches_training_evaluation(trained, dataset):
    """model.predict (serving) must reproduce the probabilities scored during evaluation."""
    test = trained.test_predictions
    rows = dataset.merge(test[["site_id", "time"]], on=["site_id", "time"])
    got = trained.model.predict(rows).set_index(rows.set_index(["site_id", "time"]).index)
    want = test.set_index(["site_id", "time"]).loc[got.index]
    np.testing.assert_allclose(got[list(PROB_COLUMNS)], want[list(PROB_COLUMNS)], atol=1e-9)
    np.testing.assert_allclose(got["p_window"], want["p_window"], atol=1e-9)


def test_serving_path_from_unlabelled_forecasts(trained, long_frames, tmp_path):
    """What the API does: common-format forecasts -> build_features -> model.predict."""
    trained.model.save(tmp_path / "m")
    model = CloudModel.load(tmp_path / "m")
    forecasts, _ = long_frames
    night = forecasts[(forecasts["time"] >= "2025-11-01T15:00Z")
                      & (forecasts["time"] < "2025-11-02T03:00Z")]
    feats = build_features(night, [SITES[0]])
    out = model.predict(feats)
    assert list(out.columns) == [*PROB_COLUMNS, "p_window"]
    np.testing.assert_allclose(out[list(PROB_COLUMNS)].sum(axis=1), 1.0)
    assert out.notna().all().all()
    assert ((out >= 0) & (out <= 1)).all().all()


def test_prediction_survives_a_missing_weather_model(trained, long_frames):
    forecasts, _ = long_frames
    night = forecasts[(forecasts["time"] >= "2025-11-01T15:00Z")
                      & (forecasts["time"] < "2025-11-02T03:00Z")
                      & (forecasts["model"] != "gem_seamless")]
    out = trained.model.predict(build_features(night, [SITES[0]]))
    np.testing.assert_allclose(out[list(PROB_COLUMNS)].sum(axis=1), 1.0)


def test_cli_train_writes_everything(dataset, tmp_path, capsys):
    path = tmp_path / "cloud_v0.parquet"
    dataset.to_parquet(path, index=False)
    code = main(["train", "--dataset", str(path), "--out", str(tmp_path / "models"),
                 "--version", "v-test", "--val-start", "2025-07-01",
                 "--test-start", "2025-10-01", "--no-ablation"])
    assert code == 0
    out = tmp_path / "models" / "v-test"
    for name in ("model_card.json", "hourly.lgb.txt", "window.lgb.txt", "calibration.json",
                 "metrics.json", "report.md", "test_predictions.parquet",
                 "figures/skill_by_region.png", "figures/reliability_usable.png"):
        assert (out / name).is_file(), name
    # strict JSON: no NaN tokens, so the app/any language can read it
    for name in ("metrics.json", "model_card.json"):
        json.loads((out / name).read_text(), parse_constant=lambda c: (_ for _ in ()).throw(
            ValueError(c)))
    assert "lightgbm" in capsys.readouterr().out
    assert main(["show", str(out)]) == 0
    assert pd.read_parquet(out / "test_predictions.parquet")["p_window"].between(0, 1).all()


def test_cli_reports_missing_dataset(tmp_path, capsys):
    assert main(["train", "--dataset", str(tmp_path / "nope.parquet")]) == 2
    assert "build-dataset" in capsys.readouterr().err
