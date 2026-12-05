import json
from datetime import date

import httpx
import numpy as np
import pandas as pd
import pytest
from weather_logger.http import HttpClient
from weather_logger.models import FetchRecord, FetchStatus
from weather_logger.sources.open_meteo import FORECAST_VARIABLES
from weather_logger.storage import LocalJsonlStore

from tests.conftest import ISLAMABAD, PARANAL, logged_record
from weather_dataset.archive import (
    ARCHIVE_FORECAST_VARIABLES,
    KINDS,
    chunk_path,
    download,
    load_archive,
    month_chunks,
)
from weather_dataset.cli import main
from weather_dataset.dataset import (
    BuildConfig,
    add_model_aggregates,
    build_dataset,
    build_features,
)
from weather_dataset.logs import normalize_logs
from weather_dataset.sun import solar_altitude_deg


def fake_open_meteo(request: httpx.Request) -> httpx.Response:
    """Answers any archive request with hourly data for the requested dates and models."""
    p = request.url.params
    hours = pd.date_range(p["start_date"], f"{p['end_date']} 23:00", freq="h")
    hourly = {"time": [t.strftime("%Y-%m-%dT%H:%M") for t in hours]}
    models = p["models"].split(",")
    for var in p["hourly"].split(","):
        for m in models:
            key = var if len(models) == 1 else f"{var}_{m}"
            hourly[key] = [float((i * 7) % 100) for i in range(len(hours))]
    return httpx.Response(200, text=json.dumps({"elevation": 500, "hourly": hourly}))


def client(handler) -> HttpClient:
    return HttpClient(transport=httpx.MockTransport(handler), sleep=lambda s: None)


def test_archive_variables_are_a_subset_of_live_ones():
    assert set(ARCHIVE_FORECAST_VARIABLES) <= set(FORECAST_VARIABLES)


def test_month_chunks_marks_partial_months():
    chunks = month_chunks(date(2024, 1, 15), date(2024, 3, 10))
    assert chunks == [
        (date(2024, 1, 15), date(2024, 1, 31), False),
        (date(2024, 2, 1), date(2024, 2, 29), True),   # leap year
        (date(2024, 3, 1), date(2024, 3, 10), False),
    ]


def test_download_writes_chunks_and_resumes(tmp_path):
    calls = []

    def handler(req):
        calls.append(req)
        return fake_open_meteo(req)

    with client(handler) as http:
        s1 = download(KINDS["forecast"], [ISLAMABAD], date(2024, 3, 1), date(2024, 4, 30),
                      tmp_path, http, sleep=lambda s: None)
        s2 = download(KINDS["forecast"], [ISLAMABAD], date(2024, 3, 1), date(2024, 4, 30),
                      tmp_path, http, sleep=lambda s: None)
    assert (s1.fetched, s2.fetched, s2.skipped) == (2, 0, 2)
    assert len(calls) == 2
    df = load_archive(tmp_path, "forecast")
    assert set(df["model"]) == set(KINDS["forecast"].models)
    assert df["time"].min() == pd.Timestamp("2024-03-01", tz="UTC")


def test_partial_month_is_replaced_once_complete(tmp_path):
    with client(fake_open_meteo) as http:
        download(KINDS["label"], [ISLAMABAD], date(2024, 3, 1), date(2024, 3, 10),
                 tmp_path, http, sleep=lambda s: None)
        assert chunk_path(tmp_path, "label", "islamabad", date(2024, 3, 1), False).exists()
        download(KINDS["label"], [ISLAMABAD], date(2024, 3, 1), date(2024, 3, 31),
                 tmp_path, http, sleep=lambda s: None)
    assert chunk_path(tmp_path, "label", "islamabad", date(2024, 3, 1), True).exists()
    assert not chunk_path(tmp_path, "label", "islamabad", date(2024, 3, 1), False).exists()


def test_rate_limit_stops_cleanly_and_keeps_finished_months(tmp_path):
    state = {"n": 0}

    def handler(req):
        state["n"] += 1
        return fake_open_meteo(req) if state["n"] == 1 else httpx.Response(429, text="limit")

    with client(handler) as http:
        s = download(KINDS["forecast"], [ISLAMABAD], date(2024, 3, 1), date(2024, 5, 31),
                     tmp_path, http, sleep=lambda s: None)
    assert s.rate_limited and s.fetched == 1
    assert chunk_path(tmp_path, "forecast", "islamabad", date(2024, 3, 1), True).exists()


def test_solar_altitude_sanity():
    noon = pd.Series(pd.to_datetime(["2025-03-20T12:07"], utc=True))  # equinox, lon 0
    assert solar_altitude_deg(noon, 0.0, 0.0)[0] == pytest.approx(90, abs=1.5)
    day = pd.Series(pd.date_range("2025-06-21", periods=24 * 60, freq="min", tz="UTC"))
    peak = solar_altitude_deg(day, 33.68, 73.05).max()  # Islamabad summer solstice
    assert peak == pytest.approx(90 - 33.68 + 23.44, abs=0.5)


def test_build_dataset_keeps_dark_hours_and_labels(tmp_path):
    with client(fake_open_meteo) as http:
        for kind in ("forecast", "label"):
            download(KINDS[kind], [ISLAMABAD, PARANAL], date(2024, 3, 1), date(2024, 3, 31),
                     tmp_path, http, sleep=lambda s: None)
    table = build_dataset(load_archive(tmp_path, "forecast"), load_archive(tmp_path, "label"),
                          [ISLAMABAD, PARANAL], BuildConfig(clear_threshold_pct=20))

    assert (table["sun_alt_deg"] < -12).all()
    assert set(table["region"]) == {"pakistan", "south_america"}
    assert {"cloud_cover__gfs_seamless", "cloud_cover__mean", "cloud_cover__spread"} \
        <= set(table.columns)
    np.testing.assert_array_equal(table["is_clear"], (table["label_cloud_cover"] < 20)
                                  .astype("int8"))
    assert 0 < len(table) < 2 * 31 * 24  # roughly half the hours are dark
    assert not table.duplicated(["site_id", "time"]).any()


def test_cli_build_and_status(tmp_path, capsys):
    with client(fake_open_meteo) as http:
        for kind in ("forecast", "label"):
            download(KINDS[kind], [ISLAMABAD], date(2024, 3, 1), date(2024, 3, 31),
                     tmp_path, http, sleep=lambda s: None)
    assert main(["build-dataset", "--data-dir", str(tmp_path)]) == 0
    assert (tmp_path / "datasets" / "cloud_v0.parquet").exists()
    assert json.loads((tmp_path / "datasets" / "cloud_v0.manifest.json").read_text())["rows"] > 0
    assert main(["status", "--data-dir", str(tmp_path)]) == 0
    assert "forecast" in capsys.readouterr().out


def test_normalize_logs_reads_logger_output(tmp_path, seven_timer_payload, open_meteo_multi):
    store = LocalJsonlStore(tmp_path)
    good = logged_record("seven_timer_astro", seven_timer_payload)
    bad = logged_record("seven_timer_astro", {}, status="error", site=PARANAL)

    def to_record(d):
        return FetchRecord(**{**d, "status": FetchStatus(d["status"])})

    store.write_batch("20261128T121500Z", "seven_timer_astro", [to_record(good), to_record(bad)])
    om = logged_record("open_meteo_forecast", open_meteo_multi,
                       params={"models": "ecmwf_ifs025,gfs_seamless"})
    store.write_batch("20261128T121500Z", "open_meteo_forecast", [to_record(om)])

    frames = normalize_logs(tmp_path)
    assert set(frames) == {"seven_timer_astro", "open_meteo_forecast"}
    assert set(frames["seven_timer_astro"]["site_id"]) == {"islamabad"}  # failed one skipped
    assert len(frames["open_meteo_forecast"]) == 5  # 3 ecmwf + 2 non-empty gfs rows


def _forecast_rows() -> pd.DataFrame:
    t = pd.Timestamp("2024-03-01T20:00", tz="UTC")
    rows = [
        {"site_id": "islamabad", "time": t, "provider": "p", "model": m, "cloud_cover": v,
         "elevation_m": 540.0}
        for m, v in (("ecmwf_ifs025", 10.0), ("gfs_seamless", 30.0), ("icon_seamless", 50.0))
    ]
    return pd.DataFrame(rows)


def test_build_features_has_aggregates_and_site_time_columns():
    feats = build_features(_forecast_rows(), [ISLAMABAD])
    row = feats.iloc[0]
    assert (row["cloud_cover__mean"], row["cloud_cover__min"], row["cloud_cover__max"]) == (
        30.0, 10.0, 50.0)
    assert row["cloud_cover__spread"] == pytest.approx(20.0)
    assert row["elevation_m"] == 540.0
    assert {"solar_hour", "doy_sin", "doy_cos", "sun_alt_deg", "region"} <= set(feats.columns)


def test_aggregates_can_exclude_a_model():
    feats = build_features(_forecast_rows(), [ISLAMABAD])
    without = add_model_aggregates(feats, models=["gfs_seamless", "icon_seamless"])
    assert without.iloc[0]["cloud_cover__mean"] == 40.0
    assert without.iloc[0]["cloud_cover__min"] == 30.0
    assert "cloud_cover__ecmwf_ifs025" in without  # raw column untouched; caller drops it
