"""`python -m weather_api` starts the server on http://0.0.0.0:8000 (reachable from a phone on
the same Wi-Fi). Options: --host, --port, --reload."""

import argparse

import uvicorn


def main() -> None:
    parser = argparse.ArgumentParser(prog="weather-api")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=8000)
    parser.add_argument("--reload", action="store_true", help="restart on code changes")
    args = parser.parse_args()
    uvicorn.run("weather_api.app:create_app", factory=True, host=args.host, port=args.port,
                reload=args.reload)


main()
