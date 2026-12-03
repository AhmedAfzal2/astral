"""Download archived forecasts (features) and ERA5 reanalysis (labels) from Open-Meteo.

- forecast: Historical Forecast API. Several NWP models side by side. Each model run's first
  hours are stitched together, so these are short-lead forecasts.
  https://open-meteo.com/en/docs/historical-forecast-api
- label: Historical Weather API, ERA5 reanalysis cloud cover (0.25 deg, ~5-day delay).
  https://open-meteo.com/en/docs/historical-weather-api

Saved as one Parquet file per site per month, already in the common format:
    <data>/archive/<kind>/site=<id>/<YYYY-MM>.parquet          complete month
    <data>/archive/<kind>/site=<id>/<YYYY-MM>.partial.parquet  current month, refetched later

Re-running skips complete months, so a download interrupted by a rate limit resumes where it
stopped. The free tier allows < 10,000 weighted calls/day; a full 41-site download takes about
one day's quota, so start with --tags pakistan if needed.
"""

from __future__ import annotations

import logging
import os
import tempfile
import time
from collections.abc import Callable, Sequence
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path

import pandas as pd
from weather_logger.http import FetchError, HttpClient
from weather_logger.models import Location
from weather_logger.sources.open_meteo import FORECAST_MODELS

from weather_dataset.normalize import normalize_open_meteo
from weather_dataset.schema import finalize

log = logging.getLogger(__name__)

# Smaller than the live variable list: these are the model inputs, and each extra variable
# costs API quota across years of data.
ARCHIVE_FORECAST_VARIABLES: tuple[str, ...] = (
    "cloud_cover",
    "cloud_cover_low",
    "cloud_cover_mid",
    "cloud_cover_high",
    "relative_humidity_2m",
    "dew_point_2m",
    "temperature_2m",
    "wind_speed_10m",
)
LABEL_VARIABLES: tuple[str, ...] = (
    "cloud_cover",
    "cloud_cover_low",
    "cloud_cover_mid",
    "cloud_cover_high",
)

# ECMWF IFS 0.25 starts 2024-02-03 in the archive; from here on all four models exist.
DEFAULT_START = date(2024, 3, 1)
LABEL_DELAY_DAYS = 6  # ERA5 lags ~5 days; one day of margin


@dataclass(frozen=True, slots=True)
class ArchiveKind:
    name: str
    url: str
    provider: str
    variables: tuple[str, ...]
    models: tuple[str, ...]


KINDS: dict[str, ArchiveKind] = {
    "forecast": ArchiveKind(
        name="forecast",
        url="https://historical-forecast-api.open-meteo.com/v1/forecast",
        provider="open_meteo_archive",
        variables=ARCHIVE_FORECAST_VARIABLES,
        models=tuple(FORECAST_MODELS),
    ),
    "label": ArchiveKind(
        name="label",
        url="https://archive-api.open-meteo.com/v1/archive",
        provider="era5",
        variables=LABEL_VARIABLES,
        models=("era5",),
    ),
}


@dataclass(slots=True)
class DownloadSummary:
    fetched: int = 0
    skipped: int = 0
    failed: list[str] = field(default_factory=list)
    rate_limited: bool = False


def default_end(today: date | None = None) -> date:
    return (today or date.today()) - timedelta(days=LABEL_DELAY_DAYS)


def month_chunks(start: date, end: date) -> list[tuple[date, date, bool]]:
    """Split [start, end] into calendar months: (first_day, last_day, is_complete_month)."""
    if end < start:
        raise ValueError(f"end {end} is before start {start}")
    chunks, cursor = [], start.replace(day=1)
    while cursor <= end:
        nxt = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
        month_end = nxt - timedelta(days=1)
        lo, hi = max(cursor, start), min(month_end, end)
        chunks.append((lo, hi, lo == cursor and hi == month_end))
        cursor = nxt
    return chunks


def chunk_path(data_dir: Path, kind: str, site_id: str, first: date, complete: bool) -> Path:
    name = f"{first:%Y-%m}.parquet" if complete else f"{first:%Y-%m}.partial.parquet"
    return data_dir / "archive" / kind / f"site={site_id}" / name


def download(
    kind: ArchiveKind,
    sites: Sequence[Location],
    start: date,
    end: date,
    data_dir: Path,
    http: HttpClient,
    *,
    request_delay_s: float = 0.3,
    sleep: Callable[[float], None] = time.sleep,
) -> DownloadSummary:
    summary = DownloadSummary()
    chunks = month_chunks(start, end)
    total = len(chunks) * len(sites)
    done = 0

    for site in sites:
        for first, last, complete in chunks:
            done += 1
            target = chunk_path(data_dir, kind.name, site.id, first, complete)
            if complete and target.exists():
                summary.skipped += 1
                continue
            try:
                frame = _fetch_chunk(kind, site, first, last, http)
            except FetchError as exc:
                if exc.http_status == 429:
                    log.warning("Rate limit reached after %d/%d chunks. Re-run later to "
                                "resume; finished months are kept.", done - 1, total)
                    summary.rate_limited = True
                    return summary
                log.warning("[%s] %s %s failed: %s", kind.name, site.id, f"{first:%Y-%m}", exc)
                summary.failed.append(f"{site.id}/{first:%Y-%m}")
                continue

            _write_parquet(frame, target)
            if complete:
                chunk_path(data_dir, kind.name, site.id, first, False).unlink(missing_ok=True)
            summary.fetched += 1
            if done % 25 == 0 or done == total:
                log.info("[%s] %d/%d chunks", kind.name, done, total)
            sleep(request_delay_s)
    return summary


def _fetch_chunk(
    kind: ArchiveKind, site: Location, first: date, last: date, http: HttpClient
) -> pd.DataFrame:
    params = {
        "latitude": site.lat,
        "longitude": site.lon,
        "start_date": first.isoformat(),
        "end_date": last.isoformat(),
        "hourly": ",".join(kind.variables),
        "models": ",".join(kind.models),
        "timezone": "UTC",
    }
    payload = http.get(kind.url, params).json()
    frame = normalize_open_meteo(payload, provider=kind.provider, models=kind.models)
    frame["site_id"] = site.id
    return finalize(frame)


def _write_parquet(frame: pd.DataFrame, target: Path) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=target.parent, suffix=".tmp")
    os.close(fd)
    try:
        frame.to_parquet(tmp, index=False)
        os.replace(tmp, target)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def load_archive(data_dir: Path, kind: str) -> pd.DataFrame:
    """Read every downloaded chunk of one kind into a single common-format frame."""
    files = sorted((data_dir / "archive" / kind).glob("site=*/*.parquet"))
    if not files:
        raise FileNotFoundError(
            f"No {kind} archive under {data_dir / 'archive' / kind}. Run download-archive first."
        )
    return pd.concat((pd.read_parquet(f) for f in files), ignore_index=True)
