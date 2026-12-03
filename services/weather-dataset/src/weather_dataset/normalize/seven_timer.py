"""7Timer! ASTRO -> common format.

7Timer reports coded indices, not physical values. Each code is converted to the midpoint of
its documented range (7Timer ASTRO product documentation):

  cloudcover   1..9   ->  0-6%, 6-19%, 19-31%, 31-44%, 44-56%, 56-69%, 69-81%, 81-94%, 94-100%
  seeing       1..8   ->  <0.5", 0.5-0.75", 0.75-1", 1-1.25", 1.25-1.5", 1.5-2", 2-2.5", >2.5"
  transparency 1..8   ->  <0.3, 0.3-0.4, 0.4-0.5, 0.5-0.6, 0.6-0.7, 0.7-0.85, 0.85-1, >1 mag/airmass
  rh2m        -4..16  ->  0-5%, 5-10%, ... 95-99%, 100%

Open-ended ranges use a value just beyond the bound. -9999 means missing.
"""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import pandas as pd

from weather_dataset.schema import empty_frame

CLOUD_PCT = {1: 3.0, 2: 12.5, 3: 25.0, 4: 37.5, 5: 50.0, 6: 62.5, 7: 75.0, 8: 87.5, 9: 97.0}
SEEING_ARCSEC = {1: 0.4, 2: 0.625, 3: 0.875, 4: 1.125, 5: 1.375, 6: 1.75, 7: 2.25, 8: 2.75}
TRANSPARENCY_MAG = {1: 0.25, 2: 0.35, 3: 0.45, 4: 0.55, 5: 0.65, 6: 0.775, 7: 0.925, 8: 1.1}


def rh_pct(code: Any) -> float | None:
    if not isinstance(code, int) or not -4 <= code <= 16:
        return None
    return 100.0 if code == 16 else (code + 4) * 5 + 2.5


def normalize_seven_timer(payload: dict[str, Any]) -> pd.DataFrame:
    if not isinstance(payload, dict) or "init" not in payload or not payload.get("dataseries"):
        return empty_frame()

    issued = datetime.strptime(str(payload["init"]), "%Y%m%d%H").replace(tzinfo=UTC)
    rows = []
    for point in payload["dataseries"]:
        hours = point.get("timepoint")
        if not isinstance(hours, int | float):
            continue
        temp = point.get("temp2m")
        rows.append({
            "time": pd.Timestamp(issued) + pd.Timedelta(hours=hours),
            "issued_at": pd.Timestamp(issued),
            "cloud_cover": CLOUD_PCT.get(point.get("cloudcover")),
            "seeing_arcsec": SEEING_ARCSEC.get(point.get("seeing")),
            "transparency_mag": TRANSPARENCY_MAG.get(point.get("transparency")),
            "relative_humidity_2m": rh_pct(point.get("rh2m")),
            "temperature_2m": temp if isinstance(temp, int | float) and temp > -9999 else None,
        })
    if not rows:
        return empty_frame()

    frame = pd.DataFrame(rows)
    frame["provider"] = "seven_timer"
    frame["model"] = "gfs_7timer"
    return frame
