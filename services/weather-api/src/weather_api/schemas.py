"""The JSON contract between this API and the app. The app's TypeScript types are generated
from these (FastAPI publishes them as OpenAPI at /openapi.json), so change them with care
and bump API_VERSION when a field is removed or renamed."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field

API_VERSION = "1"

Probability = Field(ge=0, le=1)


class SkyChances(BaseModel):
    clear: float = Probability
    thin_high: float = Probability
    blocked: float = Probability


class QualityFactors(BaseModel):
    """1 = no problem, lower = worse. None = no data for this factor."""
    darkness: float | None = None
    moon: float | None = None
    transparency: float | None = None
    seeing: float | None = None
    dew: float | None = None


class HourInputs(BaseModel):
    """Raw forecast values behind the numbers, for users who want to judge for themselves."""
    cloud_cover_by_model: dict[str, float | None]
    cloud_cover_low: float | None = None
    cloud_cover_mid: float | None = None
    cloud_cover_high: float | None = None
    models_disagree_pct: float | None = Field(None, description="spread between models")
    relative_humidity: float | None = None
    temperature_c: float | None = None
    dew_point_c: float | None = None
    wind_kmh: float | None = None
    aerosol_optical_depth: float | None = None
    dust_ugm3: float | None = None
    seeing_arcsec: float | None = None


class Hour(BaseModel):
    time: datetime
    dark: bool = Field(description="Sun below the darkness limit; only dark hours are rated")
    sun_alt_deg: float
    moon_alt_deg: float
    moon_illumination: float = Probability
    sky: SkyChances
    p_usable: float = Field(ge=0, le=1, description="clear or thin high cloud")
    p_window: float | None = Field(
        None, ge=0, le=1,
        description="this hour and the following ones of the window all usable; "
                    "null when the window would run past the dark hours")
    quality: float | None = Field(None, ge=0, le=100)
    factors: QualityFactors
    limiting_factor: str | None = None
    limiting_text: str | None = None
    inputs: HourInputs


class Window(BaseModel):
    start: datetime
    end: datetime
    hours: int
    p_usable_window: float = Probability
    quality: float = Field(ge=0, le=100)


class NightEvents(BaseModel):
    sunset: datetime | None
    dark_start: datetime | None
    dark_end: datetime | None
    sunrise: datetime | None
    moonrise: datetime | None
    moonset: datetime | None
    moon_illumination: float = Probability
    moon_phase_deg: float


class Summary(BaseModel):
    verdict: Literal["go", "maybe", "poor", "no_darkness"]
    headline: str
    best_window: Window | None
    dark_hours: int
    main_limit: str | None = Field(None, description="most frequent limiting factor tonight")


class ModelInfo(BaseModel):
    method: Literal["model", "rules"]
    version: str | None
    window_hours: int
    note: str


class Source(BaseModel):
    name: str
    ok: bool
    detail: str | None = None


class Location(BaseModel):
    lat: float
    lon: float
    elevation_m: float | None


class Forecast(BaseModel):
    api_version: str = API_VERSION
    generated_at: datetime
    location: Location
    night: date = Field(description="the date the night starts (local solar time)")
    summary: Summary
    events: NightEvents
    hours: list[Hour]
    model: ModelInfo
    sources: list[Source]
    credits: list[str]


class Health(BaseModel):
    status: Literal["ok"]
    api_version: str
    model_method: Literal["model", "rules"]
    model_version: str | None
    #: Main place search: "google" (key set) or "free" (OpenStreetMap + GeoNames).
    place_search: str = "free"


# --- Place search (location picker) ------------------------------------------------------

class PlaceSuggestion(BaseModel):
    id: str
    name: str
    detail: str | None = None
    lat: float | None = None
    lon: float | None = None


class PlaceSuggestions(BaseModel):
    provider: str
    suggestions: list[PlaceSuggestion]


class Place(BaseModel):
    id: str
    name: str
    detail: str | None = None
    lat: float
    lon: float
