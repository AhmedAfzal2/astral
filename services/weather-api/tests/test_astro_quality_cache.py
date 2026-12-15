from datetime import UTC, date, datetime, timedelta

import numpy as np
import pandas as pd
import pytest

from weather_api import astro
from weather_api.cache import TTLCache
from weather_api.quality import rate_hours


def test_islamabad_december_sunset_and_darkness():
    ev = astro.night_events(date(2026, 12, 5), 33.68, 73.05, 540)
    # Islamabad sunset in early December is about 17:00 local (UTC+5) = 12:00 UTC.
    assert abs(ev.sunset - datetime(2026, 12, 5, 12, 0, tzinfo=UTC)) < timedelta(minutes=10)
    assert ev.sunset < ev.dark_start < ev.dark_end < ev.sunrise


def test_no_astronomical_darkness_in_arctic_summer():
    ev = astro.night_events(date(2026, 6, 21), 67.86, 20.23)  # Kiruna, midsummer
    assert ev.dark_start is None and ev.sunset is None


def test_night_of_uses_local_solar_time():
    # 03:00 local solar time on Dec 6 still belongs to the night of Dec 5.
    lon = 73.05
    t = datetime(2026, 12, 6, 3, tzinfo=UTC) - timedelta(hours=lon / 15)
    assert astro.night_of(t, lon) == date(2026, 12, 5)
    assert astro.night_of(t + timedelta(hours=10), lon) == date(2026, 12, 6)


def test_hours_of_night_are_24_whole_hours():
    hours = astro.hours_of_night(date(2026, 12, 5), -70.4)
    assert len(hours) == 24 and (hours.minute == 0).all()


def test_full_moon_overhead_limits_quality():
    h = pd.DataFrame({"sun_alt_deg": [-30.0], "moon_alt_deg": [60.0],
                      "moon_illumination": [1.0]})
    r = rate_hours(h).iloc[0]
    assert r["limiting_factor"] == "moon"
    assert r["factor_moon"] == pytest.approx(0.15)
    assert r["limiting_text"] == "Moon 100% lit, 60° up"
    assert np.isnan(r["factor_seeing"])  # no seeing data -> not counted, not zero


def test_moon_below_horizon_and_thin_crescent_do_not_matter():
    h = pd.DataFrame({"sun_alt_deg": [-30.0, -30.0], "moon_alt_deg": [-10.0, 40.0],
                      "moon_illumination": [1.0, 0.05]})
    r = rate_hours(h)
    assert r["factor_moon"].iloc[0] == 1.0
    assert r["factor_moon"].iloc[1] > 0.98
    assert r["limiting_factor"].isna().all()


def test_smog_names_aerosol_as_limit():
    h = pd.DataFrame({"sun_alt_deg": [-30.0], "moon_alt_deg": [-5.0], "moon_illumination": [0.],
                      "aerosol_optical_depth": [1.0], "relative_humidity_2m": [50.0]})
    r = rate_hours(h).iloc[0]
    assert r["limiting_factor"] == "transparency" and "aerosol" in r["limiting_text"]
    assert r["quality"] == pytest.approx(30.0)


def test_twilight_is_partial_darkness():
    h = pd.DataFrame({"sun_alt_deg": [-15.0, -5.0], "moon_alt_deg": [-5.0, -5.0],
                      "moon_illumination": [0.0, 0.0]})
    r = rate_hours(h)
    assert r["factor_darkness"].tolist() == pytest.approx([0.7, 0.0])


def test_ttl_cache_expires_and_evicts():
    now = [0.0]
    cache: TTLCache[int] = TTLCache(ttl_s=10, max_items=2, clock=lambda: now[0])
    cache.put("a", 1)
    cache.put("b", 2)
    cache.put("c", 3)  # evicts "a"
    assert cache.get("a") is None and cache.get("b") == 2
    now[0] = 11
    assert cache.get("b") is None
