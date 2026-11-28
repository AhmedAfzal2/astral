"""Settings and location loading. All environment access lives in this module."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field
from importlib import resources
from pathlib import Path

from dotenv import load_dotenv

from weather_logger.models import Location


def _service_root() -> Path:
    """services/weather-logger/ for an editable/source checkout, else the current directory.

    (A regular `pip install` copies the package into site-packages, where the source tree
    and its .env don't exist, so we fall back to wherever the command is run from.)
    """
    candidate = Path(__file__).resolve().parents[2]
    return candidate if (candidate / "pyproject.toml").is_file() else Path.cwd()


SERVICE_ROOT = _service_root()


class ConfigError(Exception):
    """Raised for invalid configuration; the CLI maps it to exit code 2."""


@dataclass(frozen=True, slots=True)
class Settings:
    data_dir: Path
    locations_file: Path | None  # None -> bundled Pakistan list
    meteoblue_api_key: str | None
    http_timeout_s: float = 20.0
    max_retries: int = 3
    request_delay_s: float = 0.5
    forecast_days: int = 3
    meteoblue_packages: str = "basic-1h_clouds-3h"


def _env_float(name: str, default: float) -> float:
    raw = os.getenv(name)
    if raw in (None, ""):
        return default
    try:
        return float(raw)
    except ValueError as exc:
        raise ConfigError(f"{name} must be a number, got {raw!r}") from exc


def _env_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    if raw in (None, ""):
        return default
    try:
        return int(raw)
    except ValueError as exc:
        raise ConfigError(f"{name} must be an integer, got {raw!r}") from exc


def load_settings(
    data_dir: str | Path | None = None,
    locations_file: str | Path | None = None,
    env_file: str | Path | None = None,
) -> Settings:
    """Build Settings from (in priority order) explicit args, environment, `.env`, defaults."""
    load_dotenv(env_file or SERVICE_ROOT / ".env", override=False)

    resolved_data_dir = Path(
        data_dir or os.getenv("WEATHER_LOGGER_DATA_DIR") or SERVICE_ROOT / "data"
    )
    loc_raw = locations_file or os.getenv("WEATHER_LOGGER_LOCATIONS")

    settings = Settings(
        data_dir=resolved_data_dir,
        locations_file=Path(loc_raw) if loc_raw else None,
        meteoblue_api_key=(os.getenv("METEOBLUE_API_KEY") or "").strip() or None,
        http_timeout_s=_env_float("WEATHER_LOGGER_TIMEOUT_S", 20.0),
        max_retries=_env_int("WEATHER_LOGGER_MAX_RETRIES", 3),
        request_delay_s=_env_float("WEATHER_LOGGER_REQUEST_DELAY_S", 0.5),
        forecast_days=_env_int("WEATHER_LOGGER_FORECAST_DAYS", 3),
        meteoblue_packages=os.getenv("METEOBLUE_PACKAGES") or "basic-1h_clouds-3h",
    )
    if not 1 <= settings.forecast_days <= 7:
        raise ConfigError("WEATHER_LOGGER_FORECAST_DAYS must be between 1 and 7")
    if settings.max_retries < 1:
        raise ConfigError("WEATHER_LOGGER_MAX_RETRIES must be >= 1")
    return settings


@dataclass(frozen=True, slots=True)
class SiteConfig:
    """Everything in a locations file: the sites, plus optional per-source tag filters.

    source_filters maps a source name to the tags it is limited to. A source fetches a site
    only if the site has at least one of those tags. Sources not listed fetch every site.
    """

    locations: list[Location]
    source_filters: dict[str, frozenset[str]] = field(default_factory=dict)

    def locations_for(self, source_name: str) -> list[Location]:
        wanted = self.source_filters.get(source_name)
        if not wanted:
            return list(self.locations)
        return [loc for loc in self.locations if wanted & set(loc.tags)]


def load_site_config(path: Path | None = None) -> SiteConfig:
    """Load a locations file (the bundled default when path is None)."""
    try:
        if path is None:
            text = (
                resources.files("weather_logger")
                .joinpath("resources", "locations.json")
                .read_text(encoding="utf-8")
            )
        else:
            text = path.read_text(encoding="utf-8")
        raw = json.loads(text)
        locations = [Location.from_dict(item) for item in raw["locations"]]
        filters = {
            str(source): frozenset(str(t) for t in spec["include_tags"])
            for source, spec in raw.get("source_filters", {}).items()
        }
    except FileNotFoundError as exc:
        raise ConfigError(f"Locations file not found: {path}") from exc
    except (KeyError, TypeError, ValueError) as exc:
        raise ConfigError(f"Invalid locations file: {exc}") from exc

    ids = [loc.id for loc in locations]
    duplicates = {i for i in ids if ids.count(i) > 1}
    if duplicates:
        raise ConfigError(f"Duplicate location ids: {sorted(duplicates)}")

    all_tags = {t for loc in locations for t in loc.tags}
    for source, tags in filters.items():
        if not tags & all_tags:
            raise ConfigError(
                f"source_filters[{source!r}] matches no location (tags {sorted(tags)})"
            )
    return SiteConfig(locations=locations, source_filters=filters)


def load_locations(path: Path | None = None) -> list[Location]:
    """Just the sites, ignoring filters (kept for convenience and backwards compatibility)."""
    return load_site_config(path).locations