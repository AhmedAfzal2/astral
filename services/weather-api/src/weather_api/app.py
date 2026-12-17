"""HTTP layer only: parse the request, call the service, map errors to status codes."""

from __future__ import annotations

import logging
from datetime import UTC, date, datetime
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from weather_logger.http import HttpClient

from weather_api import __version__, astro, schemas
from weather_api.cloud import CloudPredictor
from weather_api.config import Settings, load_settings, resolve_model_dir
from weather_api.places import PlaceSearch, PlacesUnavailable, build_place_search
from weather_api.providers import ForecastUnavailable, LiveFetcher
from weather_api.service import NightOutOfRange, build_forecast, check_night

log = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    *,
    fetcher: LiveFetcher | None = None,
    predictor: CloudPredictor | None = None,
    place_search: PlaceSearch | None = None,
) -> FastAPI:
    """App factory. Tests pass their own fetcher/predictor; production builds real ones."""
    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s")
    settings = settings or load_settings()
    predictor = predictor or CloudPredictor.from_path(
        resolve_model_dir(settings.model_path), settings.fallback_window_hours)
    fetcher = fetcher or LiveFetcher(
        HttpClient(timeout_s=settings.http_timeout_s, max_retries=2), settings.cache_ttl_s)

    app = FastAPI(title="Astral weather API", version=__version__,
                  description="One night's astrophotography outlook for any location.")
    # The app talks to this API from Expo (web preview included). Read-only, no cookies.
    app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["GET"])
    app.state.settings, app.state.fetcher, app.state.predictor = settings, fetcher, predictor
    app.state.places = place_search or build_place_search(settings.google_places_key)
    log.info("Place search: %s", " -> ".join(p.name for p in app.state.places.providers))

    @app.get("/health", response_model=schemas.Health)
    def health(request: Request) -> schemas.Health:
        p: CloudPredictor = request.app.state.predictor
        return schemas.Health(status="ok", api_version=schemas.API_VERSION,
                              model_method="model" if p.model else "rules",
                              model_version=p.model.version if p.model else None,
                              place_search=request.app.state.places.providers[0].name)

    @app.get("/v1/forecast", response_model=schemas.Forecast,
             responses={422: {"description": "bad coordinates or night out of range"},
                        503: {"description": "weather provider unreachable"}})
    def forecast(
        request: Request,
        lat: Annotated[float, Query(ge=-90, le=90)],
        lon: Annotated[float, Query(ge=-180, le=180)],
        night: Annotated[date | None, Query(description="default: tonight")] = None,
    ) -> schemas.Forecast:
        s: Settings = request.app.state.settings
        now = datetime.now(UTC)
        night = night or astro.night_of(now, lon, lat, s.dark_sun_alt_deg)
        try:
            check_night(night, lat, lon, now, s.max_nights_ahead, s.dark_sun_alt_deg)
            return build_forecast(lat, lon, night, request.app.state.fetcher,
                                  request.app.state.predictor,
                                  dark_sun_alt_deg=s.dark_sun_alt_deg, now=now)
        except NightOutOfRange as exc:
            raise HTTPException(422, str(exc)) from exc
        except ForecastUnavailable as exc:
            log.warning("forecast unavailable: %s", exc)
            raise HTTPException(503, "Weather forecast provider unreachable; try again soon. "
                                     "The app keeps showing its last saved forecast.") from exc

    @app.get("/v1/places/suggest", response_model=schemas.PlaceSuggestions,
             responses={503: {"description": "place search providers unreachable"}})
    def places_suggest(
        request: Request,
        q: Annotated[str, Query(min_length=1, max_length=120)],
        lat: Annotated[float | None, Query(ge=-90, le=90)] = None,
        lon: Annotated[float | None, Query(ge=-180, le=180)] = None,
        lang: Annotated[str, Query(pattern=r"^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$")] = "en",
        session: Annotated[str | None, Query(max_length=36)] = None,
    ) -> schemas.PlaceSuggestions:
        """Type-ahead suggestions, nearest-first around lat/lon when given."""
        try:
            provider, found = request.app.state.places.suggest(q, lat, lon, lang, session)
        except PlacesUnavailable as exc:
            log.warning("place search failed: %s", exc)
            raise HTTPException(503, "Place search is unavailable right now; try again.") from exc
        return schemas.PlaceSuggestions(
            provider=provider,
            suggestions=[schemas.PlaceSuggestion(id=s.id, name=s.name, detail=s.detail,
                                                 lat=s.lat, lon=s.lon) for s in found])

    @app.get("/v1/places/resolve", response_model=schemas.Place,
             responses={503: {"description": "place search providers unreachable"}})
    def places_resolve(
        request: Request,
        id: Annotated[str, Query(min_length=3, max_length=300)],
        session: Annotated[str | None, Query(max_length=36)] = None,
    ) -> schemas.Place:
        """Exact coordinates of a suggestion the user tapped (ends the billing session)."""
        try:
            p = request.app.state.places.resolve(id, session)
        except PlacesUnavailable as exc:
            log.warning("place details failed: %s", exc)
            raise HTTPException(503, "Couldn't get that place right now; try again.") from exc
        return schemas.Place(id=p.id, name=p.name, detail=p.detail, lat=p.lat, lon=p.lon)

    return app

