"""Place search for the app's location picker.

Providers, tried in order:
- Google Places API (New), only when GOOGLE_PLACES_API_KEY is set (best results).
- Free search (no key, no card): Photon (komoot, OpenStreetMap data, made for type-ahead)
  merged with Open-Meteo geocoding (GeoNames data: good for towns and villages such as
  Naran). This is the default, and also the fallback if Google fails.

Two calls, like Google Maps itself:
1. `suggest`: type-ahead suggestions while the user types (Autocomplete).
2. `resolve`: exact coordinates of the one they tap (Place Details).

The API key lives only on this server (GOOGLE_PLACES_API_KEY in .env) and never ships in
the app. Billing: the app sends one session token from the first keystroke to the tap, so
the whole search counts as one session: Autocomplete Session Usage is free, and the single
Place Details Essentials call has 10,000 free calls a month. Only Essentials fields are
requested (the place's name comes from the suggestion, because displayName would be "Pro").
"""

from __future__ import annotations

import logging
from dataclasses import dataclass
from typing import Any, Protocol

import httpx

from weather_api import __version__
from weather_api.cache import TTLCache

log = logging.getLogger(__name__)

GOOGLE_AUTOCOMPLETE_URL = "https://places.googleapis.com/v1/places:autocomplete"
GOOGLE_DETAILS_URL = "https://places.googleapis.com/v1/places/{place_id}"
#: Essentials-tier fields only (cheapest; displayName would be "Pro").
GOOGLE_DETAILS_FIELDS = "location,shortFormattedAddress,formattedAddress"
PHOTON_URL = "https://photon.komoot.io/api/"
OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
#: Google allows at most 50 km for a location bias circle.
BIAS_RADIUS_M = 50_000.0
USER_AGENT = f"astral-weather-api/{__version__} (NUST SEECS final year project)"


class PlacesUnavailable(Exception):
    """The provider couldn't answer (network down, quota, bad key...)."""


@dataclass(frozen=True, slots=True)
class Suggestion:
    #: Provider-prefixed id: "g:<google id>", "osm:<type><id>" or "om:<geonames id>".
    id: str
    #: Main line, e.g. "Naran".
    name: str
    #: Second line, e.g. "Mansehra, Khyber Pakhtunkhwa, Pakistan".
    detail: str | None
    #: Coordinates, when the provider gives them with the suggestion (Google doesn't:
    #: call `resolve`).
    lat: float | None = None
    lon: float | None = None


@dataclass(frozen=True, slots=True)
class ResolvedPlace:
    id: str
    name: str
    detail: str | None
    lat: float
    lon: float


class Provider(Protocol):
    name: str

    def suggest(self, query: str, lat: float | None, lon: float | None, lang: str,
                session: str | None) -> list[Suggestion]: ...

    def resolve(self, place_id: str, session: str | None) -> ResolvedPlace | None: ...


def _client(timeout_s: float, transport: httpx.BaseTransport | None) -> httpx.Client:
    return httpx.Client(timeout=timeout_s, transport=transport, follow_redirects=True,
                        headers={"User-Agent": USER_AGENT, "Accept": "application/json"})


class GooglePlaces:
    name = "google"

    def __init__(self, api_key: str, timeout_s: float = 8.0,
                 transport: httpx.BaseTransport | None = None) -> None:
        self._key = api_key
        self._http = _client(timeout_s, transport)

    def suggest(self, query, lat, lon, lang, session):
        body: dict[str, Any] = {"input": query, "languageCode": lang}
        if session:
            body["sessionToken"] = session
        if lat is not None and lon is not None:
            body["locationBias"] = {"circle": {"center": {"latitude": lat, "longitude": lon},
                                               "radius": BIAS_RADIUS_M}}
        r = self._http.post(GOOGLE_AUTOCOMPLETE_URL, json=body,
                            headers={"X-Goog-Api-Key": self._key})
        _raise_for(r, "Google autocomplete")
        out = []
        for s in r.json().get("suggestions", []):
            p = s.get("placePrediction")
            if not p or not p.get("placeId"):
                continue  # query predictions ("pizza near me") aren't places
            fmt = p.get("structuredFormat") or {}
            name = (fmt.get("mainText") or {}).get("text") or (p.get("text") or {}).get("text")
            detail = (fmt.get("secondaryText") or {}).get("text")
            if name:
                out.append(Suggestion(id=f"g:{p['placeId']}", name=name, detail=detail))
        return out

    def resolve(self, place_id, session):
        if not place_id.startswith("g:"):
            return None
        raw_id = place_id[2:]
        params = {"sessionToken": session} if session else {}
        r = self._http.get(GOOGLE_DETAILS_URL.format(place_id=raw_id), params=params,
                           headers={"X-Goog-Api-Key": self._key,
                                    "X-Goog-FieldMask": GOOGLE_DETAILS_FIELDS})
        _raise_for(r, "Google place details")
        body = r.json()
        loc = body.get("location") or {}
        if "latitude" not in loc or "longitude" not in loc:
            raise PlacesUnavailable("Google returned a place without a location")
        address = body.get("shortFormattedAddress") or body.get("formattedAddress")
        return ResolvedPlace(id=place_id, name="", detail=address,
                             lat=float(loc["latitude"]), lon=float(loc["longitude"]))


class PhotonPlaces:
    """OpenStreetMap search built for type-ahead (komoot's public server, fair use)."""

    name = "osm"

    def __init__(self, timeout_s: float = 8.0,
                 transport: httpx.BaseTransport | None = None) -> None:
        self._http = _client(timeout_s, transport)

    def suggest(self, query, lat, lon, lang, session):
        params: dict[str, Any] = {"q": query, "limit": 8}
        if lang in ("en", "de", "fr"):  # Photon's languages; otherwise local names
            params["lang"] = lang
        if lat is not None and lon is not None:
            params.update(lat=lat, lon=lon)  # nearby places first
        r = self._http.get(PHOTON_URL, params=params)
        _raise_for(r, "Photon search")
        out = []
        for f in r.json().get("features", []):
            props = f.get("properties") or {}
            xy = (f.get("geometry") or {}).get("coordinates") or []
            name = props.get("name")
            if not name or len(xy) != 2:
                continue  # unnamed roads, house numbers...
            parts = [props.get(k) for k in ("district", "city", "county", "state", "country")]
            detail = ", ".join(dict.fromkeys(p for p in parts if p and p != name)) or None
            out.append(Suggestion(id=f"osm:{props.get('osm_type', '')}{props.get('osm_id', '')}",
                                  name=name, detail=detail, lat=float(xy[1]), lon=float(xy[0])))
        return out

    def resolve(self, place_id, session):
        return None  # suggestions already carry coordinates


class OpenMeteoPlaces:
    """Towns and villages by name (GeoNames data), free, no key."""

    name = "geonames"

    def __init__(self, timeout_s: float = 8.0,
                 transport: httpx.BaseTransport | None = None) -> None:
        self._http = _client(timeout_s, transport)

    def suggest(self, query, lat, lon, lang, session):
        if len(query) < 2:
            return []
        r = self._http.get(OPEN_METEO_GEOCODING_URL, params={
            "name": query, "count": 6, "language": lang, "format": "json"})
        _raise_for(r, "Open-Meteo geocoding")
        out = []
        for g in r.json().get("results") or []:
            parts = [g.get("admin2"), g.get("admin1"), g.get("country")]
            detail = ", ".join(dict.fromkeys(p for p in parts if p and p != g.get("name")))
            out.append(Suggestion(id=f"om:{g.get('id')}", name=g["name"], detail=detail or None,
                                  lat=float(g["latitude"]), lon=float(g["longitude"])))
        return out

    def resolve(self, place_id, session):
        return None


class FreePlaces:
    """Photon first (best for type-ahead), plus Open-Meteo towns Photon missed."""

    name = "free"

    def __init__(self, timeout_s: float = 8.0,
                 transport: httpx.BaseTransport | None = None) -> None:
        self.sources: list[Provider] = [PhotonPlaces(timeout_s, transport),
                                        OpenMeteoPlaces(timeout_s, transport)]

    def suggest(self, query, lat, lon, lang, session):
        merged: list[Suggestion] = []
        errors = []
        for source in self.sources:
            try:
                found = source.suggest(query, lat, lon, lang, session)
            except (httpx.HTTPError, PlacesUnavailable, ValueError, KeyError) as exc:
                errors.append(f"{source.name}: {exc}")
                continue
            for s in found:
                if not any(_same_place(s, m) for m in merged):
                    merged.append(s)
        if len(errors) == len(self.sources):
            raise PlacesUnavailable("; ".join(errors))
        return merged[:8]

    def resolve(self, place_id, session):
        return None


def _same_place(a: Suggestion, b: Suggestion) -> bool:
    """Same name within ~3 km: one entry is enough."""
    if a.lat is None or b.lat is None or a.lon is None or b.lon is None:
        return False
    return (a.name.lower() == b.name.lower()
            and abs(a.lat - b.lat) < 0.03 and abs(a.lon - b.lon) < 0.03)


def _raise_for(r: httpx.Response, what: str) -> None:
    if r.status_code >= 400:
        raise PlacesUnavailable(f"{what}: HTTP {r.status_code} {r.text[:200]}")


class PlaceSearch:
    """Tries providers in order; remembers suggestions briefly so `resolve` can be cheap."""

    def __init__(self, providers: list[Provider], cache_ttl_s: float = 600.0) -> None:
        if not providers:
            raise ValueError("at least one provider is needed")
        self.providers = providers
        self._suggest_cache: TTLCache[tuple[str, list[Suggestion]]] = TTLCache(cache_ttl_s, 2048)
        self._known: TTLCache[Suggestion] = TTLCache(cache_ttl_s, 4096)

    def suggest(self, query: str, lat: float | None = None, lon: float | None = None,
                lang: str = "en", session: str | None = None) -> tuple[str, list[Suggestion]]:
        # Bias rounded to ~10 km so the cache helps; that's plenty for ranking nearby places.
        rlat = None if lat is None else round(lat, 1)
        rlon = None if lon is None else round(lon, 1)
        key = (query.strip().lower(), rlat, rlon, lang)
        cached = self._suggest_cache.get(key)
        if cached is not None:
            return cached
        errors = []
        for p in self.providers:
            try:
                found = p.suggest(query.strip(), rlat, rlon, lang, session)
            except (httpx.HTTPError, PlacesUnavailable, ValueError) as exc:
                log.warning("place search via %s failed: %s", p.name, exc)
                errors.append(f"{p.name}: {exc}")
                continue
            for s in found:
                self._known.put(s.id, s)
            result = (p.name, found)
            self._suggest_cache.put(key, result)
            return result
        raise PlacesUnavailable("; ".join(errors))

    def resolve(self, place_id: str, session: str | None = None) -> ResolvedPlace:
        known = self._known.get(place_id)
        if known and known.lat is not None and known.lon is not None:
            return ResolvedPlace(place_id, known.name, known.detail, known.lat, known.lon)
        for p in self.providers:
            try:
                got = p.resolve(place_id, session)
            except (httpx.HTTPError, PlacesUnavailable, ValueError) as exc:
                log.warning("place details via %s failed: %s", p.name, exc)
                continue
            if got:
                name = got.name or (known.name if known else "")
                detail = (known.detail if known and known.detail else got.detail)
                return ResolvedPlace(place_id, name, detail, got.lat, got.lon)
        raise PlacesUnavailable(f"could not find place {place_id}")


def build_place_search(google_key: str | None, timeout_s: float = 8.0) -> PlaceSearch:
    """Google first when a key is set; the free search always (default and fallback)."""
    providers: list[Provider] = [GooglePlaces(google_key, timeout_s)] if google_key else []
    providers.append(FreePlaces(timeout_s))
    return PlaceSearch(providers)
