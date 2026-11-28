"""Plain data types shared across the package. No I/O here."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from enum import StrEnum
from typing import Any


@dataclass(frozen=True, slots=True)
class Location:
    id: str
    name: str
    lat: float
    lon: float
    tags: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        if not -90 <= self.lat <= 90:
            raise ValueError(f"{self.id}: latitude {self.lat} out of range")
        if not -180 <= self.lon <= 180:
            raise ValueError(f"{self.id}: longitude {self.lon} out of range")

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> Location:
        return cls(
            id=str(data["id"]),
            name=str(data.get("name", data["id"])),
            lat=float(data["lat"]),
            lon=float(data["lon"]),
            tags=tuple(data.get("tags", ())),
        )

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["tags"] = list(self.tags)
        return d


@dataclass(frozen=True, slots=True)
class SourceResponse:
    """What a source returns after a successful HTTP call."""

    url: str
    params: dict[str, Any]  # already redacted (no secrets)
    http_status: int
    payload: Any  # parsed JSON, or raw text if the provider sent invalid JSON


class FetchStatus(StrEnum):
    OK = "ok"
    ERROR = "error"


@dataclass(slots=True)
class FetchRecord:
    """One stored line: a single source x location fetch within a run."""

    schema_version: int
    run_id: str
    source: str
    location: dict[str, Any]
    requested_at: str  # ISO-8601 UTC
    duration_ms: int
    status: FetchStatus
    http_status: int | None = None
    request: dict[str, Any] | None = None
    payload: Any = None
    error: str | None = None

    def to_dict(self) -> dict[str, Any]:
        d = asdict(self)
        d["status"] = self.status.value
        return d


@dataclass(slots=True)
class SourceSummary:
    ok: int = 0
    error: int = 0
    skipped_reason: str | None = None
    output: str | None = None


@dataclass(slots=True)
class RunSummary:
    run_id: str
    sources: dict[str, SourceSummary] = field(default_factory=dict)

    @property
    def total_ok(self) -> int:
        return sum(s.ok for s in self.sources.values())

    @property
    def total_error(self) -> int:
        return sum(s.error for s in self.sources.values())
