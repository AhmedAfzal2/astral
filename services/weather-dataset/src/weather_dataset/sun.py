"""Vectorised solar altitude (low-precision almanac formula, accurate to ~0.1 degree).

Used to keep only dark hours in the training table. Millions of rows need numpy speed;
exact ephemerides (astronomy-engine) are for the live score, not for filtering.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

ASTRONOMICAL_DARK = -18.0
NAUTICAL_DARK = -12.0


def solar_altitude_deg(times: pd.Series | pd.DatetimeIndex, lat, lon) -> np.ndarray:
    """Sun altitude in degrees for UTC times at (lat, lon); lat/lon may be arrays or scalars."""
    t = pd.DatetimeIndex(pd.to_datetime(times, utc=True))
    n = t.to_julian_date().to_numpy() - 2451545.0  # days since J2000.0

    mean_lon = np.radians((280.460 + 0.9856474 * n) % 360)
    anomaly = np.radians((357.528 + 0.9856003 * n) % 360)
    ecl_lon = mean_lon + np.radians(1.915 * np.sin(anomaly) + 0.020 * np.sin(2 * anomaly))
    obliquity = np.radians(23.439 - 0.0000004 * n)

    ra = np.arctan2(np.cos(obliquity) * np.sin(ecl_lon), np.cos(ecl_lon))
    dec = np.arcsin(np.sin(obliquity) * np.sin(ecl_lon))
    gmst_deg = (280.46061837 + 360.98564736629 * n) % 360
    hour_angle = np.radians(gmst_deg + np.asarray(lon, dtype=float)) - ra

    phi = np.radians(np.asarray(lat, dtype=float))
    sin_alt = np.sin(phi) * np.sin(dec) + np.cos(phi) * np.cos(dec) * np.cos(hour_angle)
    return np.degrees(np.arcsin(np.clip(sin_alt, -1.0, 1.0)))
