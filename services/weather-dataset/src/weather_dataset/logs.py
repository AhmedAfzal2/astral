"""Convert the logger's raw files (the `weather-data` branch) into the common format."""

from __future__ import annotations

import logging
from collections import defaultdict
from pathlib import Path

import pandas as pd
from weather_logger.storage import read_batch

from weather_dataset.normalize import UnknownSourceError, normalize_record
from weather_dataset.schema import finalize

log = logging.getLogger(__name__)


def find_log_files(root: Path) -> list[Path]:
    """Accepts the branch checkout root, its `raw/` folder, or any folder below."""
    files = sorted(root.rglob("*.jsonl.gz"))
    if not files:
        raise FileNotFoundError(f"No .jsonl.gz logger files under {root}")
    return files


def normalize_logs(root: Path) -> dict[str, pd.DataFrame]:
    """Return {logger source name: common-format frame}. Failed fetches are skipped."""
    frames: dict[str, list[pd.DataFrame]] = defaultdict(list)
    skipped = 0
    for path in find_log_files(root):
        for record in read_batch(path):
            try:
                frame = normalize_record(record)
            except UnknownSourceError as exc:
                log.warning("%s: %s", path.name, exc)
                continue
            if frame.empty:
                skipped += 1
                continue
            frames[record["source"]].append(frame)
    if skipped:
        log.info("Skipped %d failed or empty fetches", skipped)
    return {src: finalize(pd.concat(parts, ignore_index=True)) for src, parts in frames.items()}


def write_normalized(frames: dict[str, pd.DataFrame], data_dir: Path) -> list[Path]:
    out_dir = data_dir / "normalized"
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = []
    for source, frame in frames.items():
        path = out_dir / f"{source}.parquet"
        frame.to_parquet(path, index=False)
        paths.append(path)
    return paths
