import httpx
import pytest

from weather_logger.http import FetchError


def test_retries_then_succeeds_on_5xx(make_http):
    calls = {"n": 0}

    def handler(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        return httpx.Response(503) if calls["n"] < 3 else httpx.Response(200, text="{}")

    with make_http(handler) as http:
        assert http.get("https://example.test", {}).status_code == 200
    assert calls["n"] == 3


def test_gives_up_after_max_retries(make_http):
    def handler(request):
        raise httpx.ConnectError("boom", request=request)

    with make_http(handler, max_retries=2) as http, pytest.raises(FetchError):
        http.get("https://example.test", {})


def test_does_not_retry_on_4xx(make_http):
    calls = {"n": 0}

    def handler(request):
        calls["n"] += 1
        return httpx.Response(400, text="bad request")

    with make_http(handler) as http, pytest.raises(FetchError) as info:
        http.get("https://example.test", {})
    assert info.value.http_status == 400
    assert calls["n"] == 1
