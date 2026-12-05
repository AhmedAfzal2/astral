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
from weather_api.providers import ForecastUnavailable, LiveFetcher
from weather_api.service import NightOutOfRange, build_forecast, check_night

log = logging.getLogger(__name__)


def create_app(
    settings: Settings | None = None,
    *,
    fetcher: LiveFetcher | None = None,
    predictor: CloudPredictor | None = None,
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

    @app.get("/health", response_model=schemas.Health)
    def health(request: Request) -> schemas.Health:
        p: CloudPredictor = request.app.state.predictor
        return schemas.Health(status="ok", api_version=schemas.API_VERSION,
                              model_method="model" if p.model else "rules",
                              model_version=p.model.version if p.model else None)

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
        night = night or astro.night_of(now, lon)
        try:
            check_night(night, lon, now, s.max_nights_ahead)
            return build_forecast(lat, lon, night, request.app.state.fetcher,
                                  request.app.state.predictor,
                                  dark_sun_alt_deg=s.dark_sun_alt_deg, now=now)
        except NightOutOfRange as exc:
            raise HTTPException(422, str(exc)) from exc
        except ForecastUnavailable as exc:
            log.warning("forecast unavailable: %s", exc)
            raise HTTPException(503, "Weather forecast provider unreachable; try again soon. "
                                     "The app keeps showing its last saved forecast.") from exc

    return app
