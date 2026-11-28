"""Storage contract. Swap LocalJsonlStore for a Supabase/S3 store later without touching sources."""

from __future__ import annotations

from collections.abc import Sequence
from typing import Protocol

from weather_logger.models import FetchRecord


class RecordStore(Protocol):
    def write_batch(self, run_id: str, source: str, records: Sequence[FetchRecord]) -> str:
        """Persist all records for one source in one run; return where they went."""
        ...
