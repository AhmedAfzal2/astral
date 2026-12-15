"""The quality rating: how good a *clear* hour would be. Kept separate from the cloud chance.

Each factor is 0..1 (1 = no problem). The rating is 100 x the product of the factors that
could be computed; a factor whose data is missing is left out and reported as None.

These are transparent rules, not learned: there is no free ground truth for seeing or
transparency to train on. The constants are in RatingConfig so they can be tuned and
justified in one place.

  darkness      exact sun altitude: 1 below -18 deg, falling to 0.4 at -12 deg (twilight)
  moon          exact moon altitude and illumination: a bright, high Moon brightens the sky
  transparency  CAMS aerosol optical depth (smog, dust) and humidity (haze)
  seeing        7Timer seeing estimate (atmospheric steadiness), when available
  dew           temperature close to dew point: optics will fog without a heater
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

FACTORS: tuple[str, ...] = ("darkness", "moon", "transparency", "seeing", "dew")


@dataclass(frozen=True, slots=True)
class RatingConfig:
    full_dark_deg: float = -18.0
    twilight_deg: float = -12.0
    twilight_floor: float = 0.4
    #: Penalty for a full Moon at >= moon_full_effect_alt_deg: factor = 1 - this.
    moon_max_penalty: float = 0.85
    moon_full_effect_alt_deg: float = 30.0
    #: Sky brightness grows faster than illuminated fraction (a half Moon is far less
    #: than half as bright as a full one): penalty uses illumination ** this.
    moon_phase_exponent: float = 1.5
    aod_clean: float = 0.1     # typical clean continental air
    aod_span: float = 0.6      # aod_clean + aod_span -> factor at its floor
    aod_floor: float = 0.3
    rh_haze_start: float = 70.0
    rh_floor: float = 0.6      # factor at 100% humidity
    seeing_good_arcsec: float = 1.0
    seeing_poor_arcsec: float = 3.0
    seeing_floor: float = 0.5
    dew_safe_spread_c: float = 5.0
    dew_floor: float = 0.8
    #: Factors at or above this are not reported as the limiting factor.
    limiting_threshold: float = 0.9


def _lerp_clip(x, x0, x1, y0, y1):
    """Linear from (x0, y0) to (x1, y1), flat outside. Works on arrays with NaN."""
    t = np.clip((np.asarray(x, float) - x0) / (x1 - x0), 0.0, 1.0)
    return y0 + t * (y1 - y0)


def rate_hours(hours: pd.DataFrame, config: RatingConfig | None = None) -> pd.DataFrame:
    """Input columns (missing ones are allowed): sun_alt_deg, moon_alt_deg, moon_illumination,
    aerosol_optical_depth, relative_humidity_2m, temperature_2m, dew_point_2m, seeing_arcsec.

    Returns factor_<name> columns, quality (0..100), limiting_factor and limiting_text.
    """
    c = config or RatingConfig()
    col = hours.get
    nan = pd.Series(np.nan, index=hours.index)
    out = pd.DataFrame(index=hours.index)

    out["factor_darkness"] = _lerp_clip(col("sun_alt_deg", nan), c.twilight_deg,
                                        c.full_dark_deg, c.twilight_floor, 1.0)
    out.loc[col("sun_alt_deg", nan) > c.twilight_deg, "factor_darkness"] = 0.0

    moon_alt = np.asarray(col("moon_alt_deg", nan), float)
    illum = np.asarray(col("moon_illumination", nan), float)
    weight = np.clip(np.sin(np.radians(moon_alt)) / np.sin(np.radians(c.moon_full_effect_alt_deg)),
                     0.0, 1.0)
    out["factor_moon"] = 1.0 - c.moon_max_penalty * illum ** c.moon_phase_exponent * weight

    aod_f = _lerp_clip(col("aerosol_optical_depth", nan), c.aod_clean, c.aod_clean + c.aod_span,
                       1.0, c.aod_floor)
    rh_f = _lerp_clip(col("relative_humidity_2m", nan), c.rh_haze_start, 100.0, 1.0, c.rh_floor)
    out["_aod_f"], out["_rh_f"] = aod_f, rh_f
    out["factor_transparency"] = np.where(np.isnan(aod_f), rh_f,
                                          np.where(np.isnan(rh_f), aod_f, aod_f * rh_f))

    out["factor_seeing"] = _lerp_clip(col("seeing_arcsec", nan), c.seeing_good_arcsec,
                                      c.seeing_poor_arcsec, 1.0, c.seeing_floor)
    spread = np.asarray(col("temperature_2m", nan), float) - np.asarray(col("dew_point_2m", nan),
                                                                         float)
    out["factor_dew"] = _lerp_clip(spread, 1.0, c.dew_safe_spread_c, c.dew_floor, 1.0)

    factors = out[[f"factor_{f}" for f in FACTORS]]
    out["quality"] = (100 * factors.prod(axis=1, skipna=True)).where(factors.notna().any(axis=1))

    worst = factors.fillna(np.inf).idxmin(axis=1).str.removeprefix("factor_")
    worst_value = factors.min(axis=1, skipna=True)
    limited = worst_value < c.limiting_threshold
    out["limiting_factor"] = worst.where(limited)
    out["limiting_text"] = [
        _describe(name, hours.loc[i], out.loc[i]) if ok else None
        for i, name, ok in zip(hours.index, worst, limited, strict=True)
    ]
    return out.drop(columns=["_aod_f", "_rh_f"])


def _describe(factor: str, h: pd.Series, f: pd.Series) -> str:
    """Plain-language reason, e.g. 'Moon 78% lit, 35 deg up'."""
    if factor == "moon":
        return f"Moon {h['moon_illumination']:.0%} lit, {h['moon_alt_deg']:.0f}° up"
    if factor == "darkness":
        return f"Twilight (Sun only {abs(h['sun_alt_deg']):.0f}° below the horizon)"
    if factor == "transparency":
        if not np.isnan(f["_aod_f"]) and (np.isnan(f["_rh_f"]) or f["_aod_f"] <= f["_rh_f"]):
            return f"Haze, smog or dust (aerosol depth {h['aerosol_optical_depth']:.2f})"
        return f"Humid, hazy air ({h['relative_humidity_2m']:.0f}% humidity)"
    if factor == "seeing":
        return f'Unsteady air (seeing about {h["seeing_arcsec"]:.1f}")'
    if factor == "dew":
        spread = h["temperature_2m"] - h["dew_point_2m"]
        return f"Dew likely ({spread:.0f}°C above dew point): use a dew heater"
    return factor
