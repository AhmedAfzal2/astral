import math

import pandas as pd
import pytest
from weather_logger.sources import REGISTRY

from tests.conftest import PARANAL, logged_record
from weather_dataset.normalize import (
    CONVERTERS,
    UnknownSourceError,
    normalize_meteoblue,
    normalize_open_meteo,
    normalize_record,
    normalize_seven_timer,
)
from weather_dataset.schema import KEY_COLUMNS, VALUE_COLUMNS


def test_every_logger_source_has_a_converter():
    assert set(CONVERTERS) == set(REGISTRY)


def test_open_meteo_splits_models_and_drops_empty_rows(open_meteo_multi):
    df = normalize_open_meteo(open_meteo_multi, provider="open_meteo",
                              models=["ecmwf_ifs025", "gfs_seamless", "icon_seamless"])
    assert set(df["model"]) == {"ecmwf_ifs025", "gfs_seamless"}  # icon absent in payload
    ecmwf = df[df["model"] == "ecmwf_ifs025"]
    assert ecmwf["cloud_cover"].tolist() == [10, 20, 30]
    assert str(df["time"].dt.tz) == "UTC"
    assert (df["elevation_m"] == 540.0).all()


def test_open_meteo_single_model_bare_keys():
    payload = {"hourly": {"time": ["2026-01-01T00:00"], "cloud_cover": [55]}}
    df = normalize_open_meteo(payload, provider="era5", models=["era5"])
    assert df["model"].tolist() == ["era5"]
    assert df["cloud_cover"].tolist() == [55]


def test_open_meteo_ignores_unknown_variables():
    payload = {"hourly": {"time": ["2026-01-01T00:00"], "cloud_cover": [5], "weird_var": [1]}}
    df = normalize_open_meteo(payload, provider="x")
    assert "weird_var" not in df.columns


def test_seven_timer_codes_become_physical_values(seven_timer_payload):
    df = normalize_seven_timer(seven_timer_payload)
    first, second = df.iloc[0], df.iloc[1]
    assert first["time"] == pd.Timestamp("2026-11-28T15:00", tz="UTC")  # init 12Z + 3h
    assert first["issued_at"] == pd.Timestamp("2026-11-28T12:00", tz="UTC")
    assert first["cloud_cover"] == 3.0
    assert first["seeing_arcsec"] == 0.875
    assert first["transparency_mag"] == 0.35
    assert first["relative_humidity_2m"] == 32.5   # code 2 -> 30-35%
    assert second["relative_humidity_2m"] == 100.0
    assert second["seeing_arcsec"] is None or math.isnan(second["seeing_arcsec"])  # -9999


def test_meteoblue_merges_packages_and_converts_wind(meteoblue_payload):
    df = normalize_meteoblue(meteoblue_payload).set_index("time")
    t18 = pd.Timestamp("2026-11-28T18:00", tz="UTC")
    t19 = pd.Timestamp("2026-11-28T19:00", tz="UTC")
    assert df.loc[t18, "cloud_cover"] == 15
    assert math.isnan(df.loc[t19, "cloud_cover"])           # 3-hourly package
    assert df.loc[t18, "wind_speed_10m"] == pytest.approx(7.2)  # 2 m/s -> km/h
    assert df.loc[t18, "issued_at"] == pd.Timestamp("2026-11-28T00:00", tz="UTC")


def test_record_adds_keys_and_lead_time(open_meteo_multi):
    rec = logged_record("open_meteo_forecast", open_meteo_multi,
                        params={"models": "ecmwf_ifs025,gfs_seamless"})
    df = normalize_record(rec)
    assert list(df.columns[: len(KEY_COLUMNS)]) == list(KEY_COLUMNS)
    assert set(df.columns) - set(KEY_COLUMNS) - {
        "issued_at", "fetched_at", "lead_hours", "run_id", "elevation_m"} <= set(VALUE_COLUMNS)
    assert (df["site_id"] == "islamabad").all()
    # no issued_at from Open-Meteo -> lead measured from fetch time (12:15 -> 18:00 = 5.75h)
    assert df["lead_hours"].min() == pytest.approx(5.75)


def test_record_lead_time_uses_model_run_when_known(seven_timer_payload):
    df = normalize_record(logged_record("seven_timer_astro", seven_timer_payload, site=PARANAL))
    assert df["lead_hours"].tolist() == [3.0, 6.0]
    assert (df["site_id"] == "paranal").all()


def test_failed_fetch_gives_empty_frame():
    assert normalize_record(logged_record("seven_timer_astro", {}, status="error")).empty


def test_unknown_source_is_an_error(seven_timer_payload):
    with pytest.raises(UnknownSourceError):
        normalize_record(logged_record("nope", seven_timer_payload))
