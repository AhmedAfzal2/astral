"""Place search: Google Places calls are faked with httpx.MockTransport (no network, no key)."""

from __future__ import annotations

import json

import httpx
import pytest
from fastapi.testclient import TestClient

from weather_api.app import create_app
from weather_api.places import FreePlaces, GooglePlaces, PlaceSearch, PlacesUnavailable

KEY = "test-key"


KPK = "Khyber Pakhtunkhwa, Pakistan"


def fake_google(calls: list[httpx.Request], fail: bool = False) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if fail:
            return httpx.Response(403, json={"error": {"message": "API key not valid"}})
        if request.url.path.endswith("places:autocomplete"):
            body = json.loads(request.content)
            assert body["input"] == "naran"
            return httpx.Response(200, json={"suggestions": [
                {"placePrediction": {
                    "placeId": "ChIJnaran", "text": {"text": "Naran, Pakistan"},
                    "structuredFormat": {"mainText": {"text": "Naran"},
                                         "secondaryText": {"text": KPK}}}},
                {"queryPrediction": {"text": {"text": "naran hotels"}}},
            ]})
        if request.url.path.endswith("/places/ChIJnaran"):
            return httpx.Response(200, json={
                "location": {"latitude": 34.9091, "longitude": 73.6509},
                "shortFormattedAddress": "Naran, Mansehra"})
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def search(calls, fail=False) -> PlaceSearch:
    return PlaceSearch([GooglePlaces(KEY, transport=fake_google(calls, fail))])


def test_suggest_sends_key_bias_and_session_and_skips_query_predictions():
    calls: list[httpx.Request] = []
    provider, found = search(calls).suggest("naran", 33.68, 73.05, "en", "sess-1")
    assert provider == "google"
    assert [(s.id, s.name, s.detail) for s in found] == [
        ("g:ChIJnaran", "Naran", "Khyber Pakhtunkhwa, Pakistan")]
    req = calls[0]
    assert req.headers["X-Goog-Api-Key"] == KEY
    body = json.loads(req.content)
    assert body["sessionToken"] == "sess-1"
    assert body["locationBias"]["circle"]["radius"] <= 50_000  # Google's maximum


def test_resolve_uses_essentials_field_mask_and_same_session():
    calls: list[httpx.Request] = []
    s = search(calls)
    s.suggest("naran", None, None, "en", "sess-1")
    place = s.resolve("g:ChIJnaran", "sess-1")
    assert (place.name, place.lat, place.lon) == ("Naran", 34.9091, 73.6509)
    assert place.detail == "Khyber Pakhtunkhwa, Pakistan"  # the suggestion's line is kept
    details = calls[-1]
    assert details.url.params["sessionToken"] == "sess-1"
    assert "displayName" not in details.headers["X-Goog-FieldMask"]  # Pro field: not billed


def test_repeated_query_is_cached():
    calls: list[httpx.Request] = []
    s = search(calls)
    s.suggest("naran", 33.68, 73.05, "en", "a")
    s.suggest("Naran ", 33.69, 73.04, "en", "b")  # same text, ~same place
    assert len(calls) == 1


def test_google_error_becomes_places_unavailable():
    with pytest.raises(PlacesUnavailable):
        search([], fail=True).suggest("naran", None, None, "en", None)


@pytest.fixture
def api(settings, fetcher, predictor):
    def make(place_search=None):
        return TestClient(create_app(settings, fetcher=fetcher, predictor=predictor,
                                     place_search=place_search))
    return make


def test_endpoints_round_trip(api):
    client = api(search([]))
    r = client.get("/v1/places/suggest", params={"q": "naran", "lat": 33.68, "lon": 73.05,
                                                 "session": "s1"})
    assert r.status_code == 200, r.text
    first = r.json()["suggestions"][0]
    r = client.get("/v1/places/resolve", params={"id": first["id"], "session": "s1"})
    assert r.status_code == 200, r.text
    assert r.json()["lat"] == pytest.approx(34.9091)


def test_endpoint_503_when_every_provider_fails(api):
    r = api(search([], fail=True)).get("/v1/places/suggest", params={"q": "naran"})
    assert r.status_code == 503


# --- Free search: Photon (OpenStreetMap) + Open-Meteo (GeoNames) --------------------------

PHOTON_NARAN = {"features": [
    {"geometry": {"coordinates": [73.6509, 34.9091]},
     "properties": {"name": "Naran", "osm_type": "N", "osm_id": 1, "county": "Mansehra",
                    "state": "Khyber Pakhtunkhwa", "country": "Pakistan"}},
    {"geometry": {"coordinates": [73.0, 33.7]}, "properties": {"street": "unnamed"}},
]}
GEONAMES_NARAN = {"results": [
    {"id": 1169000, "name": "Naran", "latitude": 34.90, "longitude": 73.65,
     "admin1": "Khyber Pakhtunkhwa", "country": "Pakistan"},  # same town: merged
    {"id": 1169001, "name": "Naran Kot", "latitude": 34.2, "longitude": 72.9,
     "admin1": "Khyber Pakhtunkhwa", "country": "Pakistan"},
]}


def fake_free(calls: list[httpx.Request], photon_down: bool = False,
              geonames_down: bool = False) -> httpx.MockTransport:
    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if request.url.host == "photon.komoot.io":
            return httpx.Response(502) if photon_down else httpx.Response(200, json=PHOTON_NARAN)
        if request.url.host == "geocoding-api.open-meteo.com":
            return (httpx.Response(500) if geonames_down
                    else httpx.Response(200, json=GEONAMES_NARAN))
        return httpx.Response(404)

    return httpx.MockTransport(handler)


def test_free_search_merges_sources_and_drops_duplicates():
    calls: list[httpx.Request] = []
    provider, found = PlaceSearch([FreePlaces(transport=fake_free(calls))]).suggest(
        "naran", 33.68, 73.05, "en", None)
    assert provider == "free"
    assert [s.name for s in found] == ["Naran", "Naran Kot"]  # unnamed road skipped
    assert found[0].id.startswith("osm:") and found[0].lat == pytest.approx(34.9091)
    assert found[0].detail == "Mansehra, Khyber Pakhtunkhwa, Pakistan"
    photon = next(c for c in calls if c.url.host == "photon.komoot.io")
    assert photon.url.params["lat"] == "33.7"  # nearby places first (bias rounded)


def test_free_search_survives_one_source_down():
    _, found = PlaceSearch([FreePlaces(transport=fake_free([], photon_down=True))]).suggest(
        "naran", None, None, "en", None)
    assert [s.name for s in found] == ["Naran", "Naran Kot"]
    with pytest.raises(PlacesUnavailable):
        PlaceSearch([FreePlaces(transport=fake_free([], True, True))]).suggest(
            "naran", None, None, "en", None)


def test_free_result_resolves_from_memory_without_another_call():
    calls: list[httpx.Request] = []
    s = PlaceSearch([FreePlaces(transport=fake_free(calls))])
    _, found = s.suggest("naran", None, None, "en", None)
    n = len(calls)
    place = s.resolve(found[1].id)
    assert (place.name, place.lat) == ("Naran Kot", 34.2) and len(calls) == n


def test_google_failure_falls_back_to_free_search():
    s = PlaceSearch([GooglePlaces(KEY, transport=fake_google([], fail=True)),
                     FreePlaces(transport=fake_free([]))])
    provider, found = s.suggest("naran", None, None, "en", "s")
    assert provider == "free" and found[0].name == "Naran"


def test_health_reports_google_when_it_is_first(api):
    assert api(search([])).get("/health").json()["place_search"] == "google"
    free = PlaceSearch([FreePlaces(transport=fake_free([]))])
    assert api(free).get("/health").json()["place_search"] == "free"
