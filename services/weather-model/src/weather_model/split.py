"""Time-based train / validation / test split."""

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from weather_model.config import SplitConfig


@dataclass(frozen=True, slots=True)
class Split:
    train: pd.DataFrame
    val: pd.DataFrame
    test: pd.DataFrame

    def describe(self) -> dict[str, dict[str, object]]:
        return {
            name: {
                "rows": len(part),
                "start": str(part["time"].min()) if len(part) else None,
                "end": str(part["time"].max()) if len(part) else None,
            }
            for name, part in (("train", self.train), ("val", self.val), ("test", self.test))
        }


def time_split(table: pd.DataFrame, config: SplitConfig) -> Split:
    """Split by valid time. Raises if any part is empty (usually: dates don't match the data)."""
    val_start = pd.Timestamp(config.val_start, tz="UTC")
    test_start = pd.Timestamp(config.test_start, tz="UTC")
    time = table["time"]
    split = Split(
        train=table[time < val_start].reset_index(drop=True),
        val=table[(time >= val_start) & (time < test_start)].reset_index(drop=True),
        test=table[time >= test_start].reset_index(drop=True),
    )
    empty = [name for name, info in split.describe().items() if info["rows"] == 0]
    if empty:
        raise ValueError(
            f"Empty {', '.join(empty)} split. Data covers {time.min()} .. {time.max()}; "
            f"val_start={config.val_start}, test_start={config.test_start}. "
            "Pass --val-start/--test-start that fall inside the data."
        )
    return split
