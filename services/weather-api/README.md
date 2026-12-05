# Astral weather API

The service the app calls. For any place on Earth and a chosen night it returns:

- **Cloud chances per hour**: P(clear / thin high cloud / blocked) from the trained model
  (`services/weather-model`), plus P(the next 3 hours are all usable).
- **Exact Sun and Moon** (astronomy-engine): sunset, darkness, moonrise, phase, altitude.
- **A quality rating** (0 to 100) for how good a *clear* hour would be: darkness, Moon,
  transparency (CAMS aerosol and humidity), seeing (7Timer) and dew. It is kept separate
  from the cloud chance on purpose. The rating also names the **limiting factor**, for example
  "Moon 78% lit, 35° up".
- **The best window** tonight, a one-line verdict, and the raw inputs from each weather model so users can judge for themselves.

```
app ──GET /v1/forecast?lat&lon[&night]──► FastAPI
                                           ├─ Open-Meteo forecast (4 models)  ─┐ in parallel,
                                           ├─ Open-Meteo air quality (CAMS)    ─┤ cached 30 min
                                           ├─ 7Timer ASTRO (seeing)            ─┘ per ~1 km
                                           ├─ build_features (same code as training) → cloud model
                                           ├─ astronomy-engine → Sun/Moon per hour
                                           └─ quality rating → best window → JSON
```

## Setup

Requires Python 3.11+ and its own virtual environment. Install the sibling packages in this order:

```powershell
cd services\weather-api
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -e ..\weather-logger
pip install -e ..\weather-dataset
pip install -e ..\weather-model
pip install -e ".[dev]"
pytest
```

## Run

```powershell
python -m weather_api            # http://localhost:8000  (also reachable on your Wi-Fi IP)
```

- http://localhost:8000/docs is interactive documentation where you can try a request.
- http://localhost:8000/v1/forecast?lat=35.03&lon=75.45 gives Deosai, tonight.
- `&night=2026-12-06` picks a later night (up to 2 nights ahead).
- http://localhost:8000/health shows which model is loaded.

**Which model is served:** the newest folder in `services\weather-model\models\`, or set
`WEATHER_MODEL_DIR` (a folder of versions) or `WEATHER_MODEL_PATH` (one version) as a
system variable or in `.env` (see `.env.example`). With no model it still works, using
**rules** (a vote of the weather models), and says so in `model.method`.

## Behaviour worth knowing

- **Times are UTC** (ISO 8601 with `Z`). The app shows them in the phone's time zone.
- **A night** runs from local *solar* noon to the next solar noon, so no time-zone database
  is needed anywhere in the world. Only hours with the Sun below −12° (the same rule as the
  training data) are rated.
- **When a source fails:** if the cloud forecast is down the response is `503`, and the app keeps
  its last saved forecast. If air quality or 7Timer is down, the response still comes back:
  those factors are `null`, and `sources` shows what failed.
- **Credits:** Open-Meteo data is CC BY 4.0. The `credits` list must be shown in the app.

## Known limitations

- The quality rating is a set of transparent rules, not a learned model. There is no free
  ground truth for seeing or transparency. Its constants live in `quality.RatingConfig`.
- 7Timer seeing is coarse (3-hourly, often off by ±30%).
- The cache is in memory, so it is lost on restart. That is fine for one server.
