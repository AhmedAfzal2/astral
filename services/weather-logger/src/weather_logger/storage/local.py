"""Gzipped JSON Lines on disk, Hive-style partitioned so pandas/DuckDB can read it directly:

    <root>/raw/source=<name>/date=<YYYY-MM-DD>/run=<run_id>.jsonl.gz

Raw payloads are stored untouched ("log raw, parse later"): if we parse wrongly today,
we can re-parse; if we throw data away today, it's gone.
"""

from __future__ import annotations

import gzip
import json
import os
import tempfile
from collections.abc import Sequence
from pathlib import Path

from weather_logger.models import FetchRecord


class LocalJsonlStore:
    def __init__(self, root: Path) -> None:
        self._root = root

    def path_for(self, run_id: str, source: str) -> Path:
        date = f"{run_id[0:4]}-{run_id[4:6]}-{run_id[6:8]}"  # run_id is YYYYMMDDTHHMMSSZ
        return self._root / "raw" / f"source={source}" / f"date={date}" / f"run={run_id}.jsonl.gz"

    def write_batch(self, run_id: str, source: str, records: Sequence[FetchRecord]) -> str:
        target = self.path_for(run_id, source)
        target.parent.mkdir(parents=True, exist_ok=True)

        # Write to a temp file then rename: a crash never leaves a half-written file behind.
        fd, tmp_name = tempfile.mkstemp(dir=target.parent, suffix=".tmp")
        try:
            with os.fdopen(fd, "wb") as raw, gzip.GzipFile(fileobj=raw, mode="wb") as gz:
                for record in records:
                    line = json.dumps(record.to_dict(), ensure_ascii=False, separators=(",", ":"))
                    gz.write(line.encode("utf-8") + b"\n")
            os.replace(tmp_name, target)
        except BaseException:
            Path(tmp_name).unlink(missing_ok=True)
            raise
        return str(target)


def read_batch(path: Path) -> list[dict]:
    """Convenience reader (used by tests and, later, the training pipeline)."""
    with gzip.open(path, "rt", encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]
