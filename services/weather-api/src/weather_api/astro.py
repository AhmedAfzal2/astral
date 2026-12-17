"""Exact Sun and Moon positions (astronomy-engine), and which hours belong to a night.

No time-zone database is needed: a "night of date D" runs from local *solar* noon on D to
solar noon on D+1 (solar noon = 12:00 UTC - longitude/15 h). That works at any longitude,
and the app shows the UTC times in the phone's own time zone.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

import astronomy as ae
import pandas as pd

ASTRONOMICAL_DARK = -18.0


def _to_time(t: datetime) -> ae.Time:
    t = t.astimezone(UTC)
    return ae.Time.Make(t.year, t.month, t.day, t.hour, t.minute, t.second + t.microsecond / 1e6)


def _to_datetime(t: ae.Time | None) -> datetime | None:
    return None if t is None else t.Utc().replace(tzinfo=UTC)


def solar_noon_utc(day: date, lon: float) -> datetime:
    return datetime(day.year, day.month, day.day, 12, tzinfo=UTC) - timedelta(hours=lon / 15)


def night_bounds(day: date, lon: float) -> tuple[datetime, datetime]:
    """[local solar noon on `day`, local solar noon the next day), UTC."""
    start = solar_noon_utc(day, lon)
    return start, start + timedelta(days=1)


def night_of(now: datetime, lon: float, lat: float | None = None,
             dark_sun_alt_deg: float = -12.0) -> date:
    """Which night is "tonight" at `now`.

    A night of date D runs from local solar noon on D to solar noon on D+1. But once that
    night's dark hours are over (the Sun has risen past `dark_sun_alt_deg` in the morning),
    "tonight" is the coming night, so in the morning the app shows this evening, not the
    night that just ended. With no darkness at all, the switch is at sunrise; with no
    sunrise (polar night), at solar noon. Without `lat`, only the solar-noon rule is used.
    """
    local_solar = now.astimezone(UTC) + timedelta(hours=lon / 15)
    day = (local_solar - timedelta(hours=12)).date()
    if lat is None:
        return day
    end = morning_end_of_night(day, lat, lon, dark_sun_alt_deg)
    return day + timedelta(days=1) if end is not None and now.astimezone(UTC) >= end else day


def morning_end_of_night(day: date, lat: float, lon: float,
                         dark_sun_alt_deg: float = -12.0) -> datetime | None:
    """When night `day` stops being useful: the Sun rising past the darkness limit,
    else sunrise, else None (the Sun stays down until solar noon)."""
    obs = ae.Observer(lat, lon, 0.0)
    midnight = solar_noon_utc(day, lon) + timedelta(hours=12)
    for alt in (dark_sun_alt_deg, -0.833):
        t = ae.SearchAltitude(ae.Body.Sun, obs, ae.Direction.Rise, _to_time(midnight), 0.5, alt)
        if t is not None:
            return _to_datetime(t)
    return None


def hours_of_night(day: date, lon: float) -> pd.DatetimeIndex:
    """Whole UTC hours inside the night window."""
    start, end = night_bounds(day, lon)
    first = pd.Timestamp(start).ceil("h")
    return pd.date_range(first, pd.Timestamp(end), freq="h", inclusive="left")


def _altitude(body: ae.Body, t: ae.Time, obs: ae.Observer) -> float:
    eq = ae.Equator(body, t, obs, True, True)
    return ae.Horizon(t, obs, eq.ra, eq.dec, ae.Refraction.Normal).altitude


def sky_positions(times: pd.DatetimeIndex, lat: float, lon: float,
                  elevation_m: float = 0.0) -> pd.DataFrame:
    """Per UTC hour: sun_alt_deg, moon_alt_deg, moon_illumination (0..1). Exact, not modelled."""
    obs = ae.Observer(lat, lon, elevation_m)
    rows = []
    for ts in times:
        t = _to_time(ts.to_pydatetime())
        rows.append({
            "sun_alt_deg": _altitude(ae.Body.Sun, t, obs),
            "moon_alt_deg": _altitude(ae.Body.Moon, t, obs),
            "moon_illumination": ae.Illumination(ae.Body.Moon, t).phase_fraction,
        })
    return pd.DataFrame(rows, index=times)


@dataclass(frozen=True, slots=True)
class NightEvents:
    """UTC times; None when it doesn't happen that night (e.g. no full darkness in summer
    at high latitude, or the Moon stays below / above the horizon)."""

    sunset: datetime | None
    dark_start: datetime | None  # sun reaches -18 deg (astronomical darkness)
    dark_end: datetime | None
    sunrise: datetime | None
    moonrise: datetime | None
    moonset: datetime | None
    moon_illumination: float     # at the middle of the night
    moon_phase_deg: float        # 0 new, 90 first quarter, 180 full, 270 last quarter


def night_events(day: date, lat: float, lon: float, elevation_m: float = 0.0) -> NightEvents:
    obs = ae.Observer(lat, lon, elevation_m)
    start, end = night_bounds(day, lon)
    t0, span = _to_time(start), (end - start).total_seconds() / 86400

    def search(body: ae.Body, direction: ae.Direction, altitude: float) -> datetime | None:
        found = _to_datetime(ae.SearchAltitude(body, obs, direction, t0, span, altitude))
        return found if found is not None and found < end else None

    def rise_set(body: ae.Body, direction: ae.Direction) -> datetime | None:
        found = _to_datetime(ae.SearchRiseSet(body, obs, direction, t0, span))
        return found if found is not None and found < end else None

    middle = _to_time(start + (end - start) / 2)
    return NightEvents(
        sunset=rise_set(ae.Body.Sun, ae.Direction.Set),
        dark_start=search(ae.Body.Sun, ae.Direction.Set, ASTRONOMICAL_DARK),
        dark_end=search(ae.Body.Sun, ae.Direction.Rise, ASTRONOMICAL_DARK),
        sunrise=rise_set(ae.Body.Sun, ae.Direction.Rise),
        moonrise=rise_set(ae.Body.Moon, ae.Direction.Rise),
        moonset=rise_set(ae.Body.Moon, ae.Direction.Set),
        moon_illumination=float(ae.Illumination(ae.Body.Moon, middle).phase_fraction),
        moon_phase_deg=float(ae.MoonPhase(middle)),
    )


__all__ = ["NightEvents", "hours_of_night", "morning_end_of_night", "night_bounds",
           "night_events", "night_of",
           "sky_positions"]
