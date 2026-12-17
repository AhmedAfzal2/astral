"""Puts one night's outlook together: live data -> cloud chances + exact sky + quality rating."""

from __future__ import annotations

import math
from collections import Counter
from dataclasses import dataclass
from datetime import UTC, date, datetime

import numpy as np
import pandas as pd

from weather_api import astro, schemas
from weather_api.cloud import CloudPredictor
from weather_api.providers import LiveData, LiveFetcher
from weather_api.quality import FACTORS, RatingConfig, rate_hours

WEATHER_MEANS = ("relative_humidity_2m", "temperature_2m", "dew_point_2m", "wind_speed_10m")
FACTOR_NAMES = {"darkness": "Twilight", "moon": "Moonlight", "transparency": "Haze or humidity",
                "seeing": "Unsteady air", "dew": "Dew"}


@dataclass(frozen=True, slots=True)
class VerdictConfig:
    go_window: float = 0.6
    go_quality: float = 60.0
    maybe_window: float = 0.3


class NightOutOfRange(ValueError):
    pass


def check_night(night: date, lat: float, lon: float, now: datetime, max_ahead: int,
                dark_sun_alt_deg: float = -12.0) -> None:
    tonight = astro.night_of(now, lon, lat, dark_sun_alt_deg)
    ahead = (night - tonight).days
    if not 0 <= ahead <= max_ahead:
        raise NightOutOfRange(
            f"night must be between {tonight} and the {max_ahead} following nights "
            f"(forecasts further ahead are not reliable enough to rate)"
        )


def build_forecast(
    lat: float,
    lon: float,
    night: date,
    fetcher: LiveFetcher,
    predictor: CloudPredictor,
    *,
    dark_sun_alt_deg: float = -12.0,
    now: datetime | None = None,
    rating: RatingConfig | None = None,
    verdict: VerdictConfig | None = None,
) -> schemas.Forecast:
    now = now or datetime.now(UTC)
    times = astro.hours_of_night(night, lon)
    live = fetcher.fetch(lat, lon, times[0].date(), times[-1].date())
    cloud = predictor.predict(live.forecast, lat, lon)

    covered = times.intersection(cloud.probs.dropna(subset=["p_clear"]).index)
    elevation = _first(live.forecast.get("elevation_m"))
    hours = pd.concat([
        astro.sky_positions(covered, lat, lon, elevation or 0.0),
        cloud.probs.reindex(covered),
        _weather(live, covered),
    ], axis=1)
    hours["dark"] = hours["sun_alt_deg"] < dark_sun_alt_deg
    hours = pd.concat([hours, rate_hours(hours, rating)], axis=1)
    # Only dark hours are rated; daytime "limits" would be noise in the app.
    hours.loc[~hours["dark"], ["quality", "limiting_factor", "limiting_text"]] = np.nan
    hours["p_window"] = _window_where_dark(hours, cloud.window_hours)

    best = _best_window(hours, cloud.window_hours)
    events = astro.night_events(night, lat, lon, elevation or 0.0)
    return schemas.Forecast(
        generated_at=now,
        location=schemas.Location(lat=lat, lon=lon, elevation_m=elevation),
        night=night,
        summary=_summary(hours, best, verdict or VerdictConfig()),
        events=schemas.NightEvents(**{f: getattr(events, f) for f in
                                      schemas.NightEvents.model_fields}),
        hours=[_hour(t, row, cloud.features) for t, row in hours.iterrows()],
        model=schemas.ModelInfo(
            method=cloud.method, version=cloud.model_version, window_hours=cloud.window_hours,
            note=("Calibrated cloud model trained on ERA5 reanalysis." if cloud.method == "model"
                  else "Model unavailable: chances come from a vote of the weather models."),
        ),
        sources=[schemas.Source(name=s.name, ok=s.ok, detail=s.detail) for s in live.sources],
        credits=[s.credit for s in live.sources if s.ok and s.credit],
    )


def _weather(live: LiveData, times: pd.DatetimeIndex) -> pd.DataFrame:
    """Per hour: means across weather models, CAMS aerosol/dust, nearest 7Timer seeing."""
    cols = [c for c in WEATHER_MEANS if c in live.forecast]
    out = live.forecast.groupby("time")[cols].mean().reindex(times)
    if live.air is not None and not live.air.empty:
        air = live.air.groupby("time")[[c for c in ("aerosol_optical_depth", "dust")
                                       if c in live.air]].mean()
        out = out.join(air.reindex(times))
    if live.seeing is not None and not live.seeing.empty and "seeing_arcsec" in live.seeing:
        seeing = live.seeing[["time", "seeing_arcsec"]].dropna().sort_values("time")
        left = pd.DataFrame({"time": times})
        matched = pd.merge_asof(left, seeing, on="time", direction="nearest",
                                tolerance=pd.Timedelta(minutes=90))  # 7Timer is 3-hourly
        out["seeing_arcsec"] = matched["seeing_arcsec"].to_numpy()
    return out


def _window_where_dark(hours: pd.DataFrame, window: int) -> pd.Series:
    """Keep p_window only where this hour and the next window-1 hours exist and are dark."""
    dark = hours["dark"]
    ok = pd.Series(True, index=hours.index)
    for k in range(window):
        later = dark.reindex(hours.index + pd.Timedelta(hours=k))
        ok &= later.fillna(False).astype(bool).to_numpy()
    return hours["p_window"].where(ok)


def _best_window(hours: pd.DataFrame, window: int) -> schemas.Window | None:
    """Rank windows by chance of usable sky x average quality over the window."""
    candidates = hours.dropna(subset=["p_window"])
    if candidates.empty:
        return None
    mean_quality = pd.Series(
        [hours["quality"].reindex(pd.date_range(t, periods=window, freq="h")).mean()
         for t in candidates.index], index=candidates.index)
    score = candidates["p_window"] * mean_quality.fillna(100) / 100
    start = score.idxmax()
    return schemas.Window(
        start=start, end=start + pd.Timedelta(hours=window), hours=window,
        p_usable_window=float(candidates.loc[start, "p_window"]),
        quality=float(mean_quality.fillna(100).loc[start]),
    )


def _summary(hours: pd.DataFrame, best: schemas.Window | None,
             cfg: VerdictConfig) -> schemas.Summary:
    dark = hours[hours["dark"]]
    limits = Counter(dark["limiting_factor"].dropna())
    main = FACTOR_NAMES.get(limits.most_common(1)[0][0]) if limits else None
    if dark.empty:
        return schemas.Summary(verdict="no_darkness", best_window=None, dark_hours=0,
                               headline="The sky doesn't get dark enough tonight.")
    if best is None:
        verdict, headline = "poor", "No dark stretch long enough for a usable window."
    else:
        p, q = best.p_usable_window, best.quality
        limit = f" Main limit: {main.lower()}." if main else ""
        if p >= cfg.go_window and q >= cfg.go_quality:
            verdict, headline = "go", f"Good chance of a clear window ({p:.0%}).{limit}"
        elif p >= cfg.go_window:
            verdict = "maybe"
            headline = (f"Likely clear ({p:.0%}), but sky quality is reduced "
                        f"({q:.0f}/100).{limit}")
        elif p >= cfg.maybe_window:
            verdict, headline = "maybe", f"Possible clear window ({p:.0%}).{limit}"
        else:
            verdict, headline = "poor", f"Clear skies unlikely ({p:.0%} at best)."
    return schemas.Summary(verdict=verdict, headline=headline, best_window=best,
                           dark_hours=int(len(dark)), main_limit=main)


def _hour(t: pd.Timestamp, row: pd.Series, features: pd.DataFrame) -> schemas.Hour:
    f = features.loc[t] if t in features.index else pd.Series(dtype=float)
    by_model = {c.removeprefix("cloud_cover__"): _num(f[c]) for c in f.index
                if c.startswith("cloud_cover__")
                and c.removeprefix("cloud_cover__") not in ("mean", "spread", "min", "max")}
    return schemas.Hour(
        time=t.to_pydatetime(),
        dark=bool(row["dark"]),
        sun_alt_deg=float(row["sun_alt_deg"]),
        moon_alt_deg=float(row["moon_alt_deg"]),
        moon_illumination=float(row["moon_illumination"]),
        sky=schemas.SkyChances(clear=row["p_clear"], thin_high=row["p_thin_high"],
                               blocked=row["p_blocked"]),
        p_usable=float(1 - row["p_blocked"]),
        p_window=_num(row["p_window"]),
        quality=_num(row["quality"]),
        factors=schemas.QualityFactors(**{k: _num(row[f"factor_{k}"]) for k in FACTORS}),
        limiting_factor=row["limiting_factor"] if isinstance(row["limiting_factor"], str)
        else None,
        limiting_text=row["limiting_text"] if isinstance(row["limiting_text"], str) else None,
        inputs=schemas.HourInputs(
            cloud_cover_by_model=by_model,
            cloud_cover_low=_num(f.get("cloud_cover_low__mean")),
            cloud_cover_mid=_num(f.get("cloud_cover_mid__mean")),
            cloud_cover_high=_num(f.get("cloud_cover_high__mean")),
            models_disagree_pct=_num(f.get("cloud_cover__spread")),
            relative_humidity=_num(row.get("relative_humidity_2m")),
            temperature_c=_num(row.get("temperature_2m")),
            dew_point_c=_num(row.get("dew_point_2m")),
            wind_kmh=_num(row.get("wind_speed_10m")),
            aerosol_optical_depth=_num(row.get("aerosol_optical_depth")),
            dust_ugm3=_num(row.get("dust")),
            seeing_arcsec=_num(row.get("seeing_arcsec")),
        ),
    )


def _num(x) -> float | None:
    """NaN/None -> None (JSON null); numbers -> plain float rounded for a lean response."""
    if x is None:
        return None
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return None if math.isnan(v) else round(v, 4)


def _first(series: pd.Series | None) -> float | None:
    if series is None:
        return None
    s = series.dropna()
    return float(s.iloc[0]) if len(s) else None
