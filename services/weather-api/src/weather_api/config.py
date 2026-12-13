"""Settings. All environment access lives here; everything else receives a Settings object."""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

SERVICE_ROOT = Path(__file__).resolve().parents[2]


class ConfigError(Exception):
    pass


@dataclass(frozen=True, slots=True)
class Settings:
    #: A model folder, or a folder of model versions (newest used), or None (rules only).
    model_path: Path | None = None
    cache_ttl_s: float = 1800.0
    http_timeout_s: float = 15.0
    max_nights_ahead: int = 2
    #: Hours with the sun below this count as "dark" (same as the training data).
    dark_sun_alt_deg: float = -12.0
    #: Hours in a "usable window" when the model is unavailable (rules fallback).
    fallback_window_hours: int = 3
    #: Google Places API (New) key for the app's place search; None = free search only.
    google_places_key: str | None = None


def _float(name: str, default: float) -> float:
    raw = os.getenv(name)
    try:
        return default if raw in (None, "") else float(raw)
    except ValueError as exc:
        raise ConfigError(f"{name} must be a number, got {raw!r}") from exc


def load_settings(env_file: Path | None = None) -> Settings:
    load_dotenv(env_file or SERVICE_ROOT / ".env", override=False)
    model = os.getenv("WEATHER_MODEL_PATH") or os.getenv("WEATHER_MODEL_DIR")
    default_models = SERVICE_ROOT.parent / "weather-model" / "models"
    settings = Settings(
        model_path=Path(model) if model else (default_models if default_models.is_dir()
                                              else None),
        cache_ttl_s=_float("WEATHER_API_CACHE_TTL_S", 1800.0),
        http_timeout_s=_float("WEATHER_API_HTTP_TIMEOUT_S", 15.0),
        max_nights_ahead=int(_float("WEATHER_API_MAX_NIGHTS_AHEAD", 2)),
        google_places_key=(os.getenv("GOOGLE_PLACES_API_KEY") or "").strip() or None,
    )
    if not 0 <= settings.max_nights_ahead <= 5:
        raise ConfigError("WEATHER_API_MAX_NIGHTS_AHEAD must be between 0 and 5")
    return settings


def resolve_model_dir(path: Path | None) -> Path | None:
    """A model folder as is; a folder of versions -> the newest one (by name, then mtime)."""
    if path is None or not path.exists():
        return None
    if (path / "model_card.json").is_file():
        return path
    versions = [p for p in path.iterdir() if (p / "model_card.json").is_file()]
    if not versions:
        return None
    return max(versions, key=lambda p: (p.name, p.stat().st_mtime))
