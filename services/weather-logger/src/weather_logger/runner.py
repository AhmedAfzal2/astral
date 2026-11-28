"""Orchestrates one logging run: every source x every location, failures isolated."""

from __future__ import annotations

import logging
import time
from collections.abc import Callable, Sequence
from datetime import UTC, datetime

from weather_logger import RECORD_SCHEMA_VERSION
from weather_logger.config import SiteConfig
from weather_logger.http import FetchError
from weather_logger.models import (
    FetchRecord,
    FetchStatus,
    Location,
    RunSummary,
    SourceSummary,
)
from weather_logger.sources.base import ForecastSource
from weather_logger.storage.base import RecordStore

log = logging.getLogger(__name__)


def make_run_id(now: datetime) -> str:
    return now.astimezone(UTC).strftime("%Y%m%dT%H%M%SZ")


def run_once(
    sources: Sequence[ForecastSource],
    sites: SiteConfig,
    store: RecordStore | None,
    *,
    request_delay_s: float = 0.0,
    clock: Callable[[], datetime] = lambda: datetime.now(UTC),
    sleep: Callable[[float], None] = time.sleep,
) -> RunSummary:
    """Fetch every source for its sites. `store=None` means dry run (nothing written).

    Each source only fetches the sites its filter allows (see SiteConfig.source_filters),
    e.g. to keep a credit-limited provider to one region.

    One failing location or provider never stops the others; errors are recorded as data,
    which also lets us measure each provider's reliability later.
    """
    run_id = make_run_id(clock())
    summary = RunSummary(run_id=run_id)

    for source in sources:
        src_summary = SourceSummary()
        summary.sources[source.name] = src_summary

        reason = source.unavailable_reason()
        if reason:
            src_summary.skipped_reason = reason
            log.info("[%s] skipped: %s", source.name, reason)
            continue

        locations = sites.locations_for(source.name)
        if not locations:
            src_summary.skipped_reason = "no sites match this source's filter"
            log.info("[%s] skipped: %s", source.name, src_summary.skipped_reason)
            continue

        records: list[FetchRecord] = []
        for i, location in enumerate(locations):
            if i and request_delay_s:
                sleep(request_delay_s)  # be polite to free APIs
            records.append(_fetch_one(source, location, run_id, clock))

        src_summary.ok = sum(r.status is FetchStatus.OK for r in records)
        src_summary.error = len(records) - src_summary.ok
        log.info("[%s] %d ok, %d failed", source.name, src_summary.ok, src_summary.error)

        if store is not None and records:
            src_summary.output = store.write_batch(run_id, source.name, records)

    return summary


def _fetch_one(
    source: ForecastSource,
    location: Location,
    run_id: str,
    clock: Callable[[], datetime],
) -> FetchRecord:
    started_at = clock()
    t0 = time.perf_counter()
    base = dict(
        schema_version=RECORD_SCHEMA_VERSION,
        run_id=run_id,
        source=source.name,
        location=location.to_dict(),
        requested_at=started_at.astimezone(UTC).isoformat(),
    )
    try:
        resp = source.fetch(location)
    except FetchError as exc:
        log.warning("[%s] %s failed: %s", source.name, location.id, exc)
        return FetchRecord(
            **base,
            duration_ms=_elapsed_ms(t0),
            status=FetchStatus.ERROR,
            http_status=exc.http_status,
            error=str(exc),
        )
    except Exception as exc:  # a bug in one source must not kill the whole run
        log.exception("[%s] %s unexpected error", source.name, location.id)
        return FetchRecord(
            **base,
            duration_ms=_elapsed_ms(t0),
            status=FetchStatus.ERROR,
            error=f"{type(exc).__name__}: {exc}",
        )

    return FetchRecord(
        **base,
        duration_ms=_elapsed_ms(t0),
        status=FetchStatus.OK,
        http_status=resp.http_status,
        request={"url": resp.url, "params": resp.params},
        payload=resp.payload,
    )


def _elapsed_ms(t0: float) -> int:
    return int((time.perf_counter() - t0) * 1000)