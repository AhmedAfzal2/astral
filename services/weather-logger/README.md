# Astral weather logger

Snapshots astronomy-relevant forecasts from several providers, four times a day, for a fixed list of
Pakistani sites. The logged data serves two purposes:

1. **Training data** for the Weather Module's cloud-correction model. 7Timer! and meteoblue keep no
   free archive, so anything not logged now is lost.
2. **Provider reliability stats** (uptime, latency, errors), since failures are logged too.

This service is independent of the Expo app. It shares the repo, not the code.

## Sources

| Name                     | Provider                      | Key? | What it adds                                                                                                |
| ------------------------ | ----------------------------- | ---- | ----------------------------------------------------------------------------------------------------------- |
| `open_meteo_forecast`    | Open-Meteo Forecast API       | No   | Cloud total/low/mid/high, humidity, dew point, wind, visibility, from ECMWF, GFS, ICON and GEM side by side |
| `open_meteo_air_quality` | Open-Meteo Air Quality (CAMS) | No   | Aerosol optical depth, dust, PM2.5/PM10 (smog/haze)                                                         |
| `seven_timer_astro`      | 7Timer! ASTRO                 | No   | Seeing and transparency indices (GFS-based, 3-hourly)                                                       |
| `meteoblue`              | meteoblue Free Weather API    | Yes  | Independent cloud forecast (skipped if no key)                                                              |

Open-Meteo data is CC-BY 4.0: credit "Weather data by Open-Meteo.com" wherever it is shown.

## Sites

`src/weather_logger/resources/locations.json` lists 41 sites:

- **15 in Pakistan** (tag `pakistan`): the deep-validation region. Cities cover smog and dust;
  mountain sites cover the places astrophotographers actually go.
- **26 worldwide** (tag `global`): a spread of climates (desert, maritime, tropical,
  high-latitude, mountain) and well-known observatories, so the model can be trained and
  tested beyond Pakistan, including leave-one-region-out evaluation.

Each site has tags for region (`europe`, `south_america`, ...) and type (`desert`,
`observatory`, `city`, ...). Use them to select sites: `run --tags observatory`.

`source_filters` limits a source to sites with certain tags. meteoblue is limited to
`pakistan` because its free credits are limited. Sources not listed fetch every site.

To add a site, append an entry with a new unique `id`. Never rename or reuse an existing `id`.

## Setup (local)

Requires Python 3.11+.

```bash
cd services/weather-logger
python -m venv .venv
# Windows (PowerShell):  .venv\Scripts\Activate.ps1
# macOS/Linux:           source .venv/bin/activate
pip install -e ".[dev]"
cp .env.example .env       # Windows: copy .env.example .env   (then add your keys)
```

## Usage

```bash
python -m weather_logger list-sources
python -m weather_logger list-locations                           # add --tags pakistan to filter
python -m weather_logger run --dry-run -v                         # fetch, don't write
python -m weather_logger run --sources seven_timer_astro --locations islamabad
python -m weather_logger run                                      # everything -> ./data
pytest                                                            # tests (no network needed)
```

## Output format

```
data/raw/source=<source>/date=<YYYY-MM-DD>/run=<YYYYMMDDTHHMMSSZ>.jsonl.gz
```

One gzipped JSON line per location: `schema_version`, `run_id`, `source`, `location`,
`requested_at`, `duration_ms`, `status` (`ok`/`error`), `http_status`, `request` (secrets redacted),
`payload` (the provider's raw, unparsed response) and `error`.

Load everything with pandas:

```python
import pandas as pd, pathlib
files = pathlib.Path("data/raw").rglob("*.jsonl.gz")
df = pd.concat(pd.read_json(f, lines=True) for f in files)
```

## Scheduled runs

`.github/workflows/weather-logger.yml` runs this at 00:15, 06:15, 12:15 and 18:15 UTC and commits
the output to the **`weather-data`** branch (never merge that branch into `main`). GitHub only runs
workflows that exist on the default branch, so the schedule (and the manual **Run workflow**
button in the Actions tab) appears after this is merged. Before that, pull requests run the tests only.

## Adding a provider

1. Create `src/weather_logger/sources/<provider>.py` with a `ForecastSource` subclass that sets
   `name` and implements `build_request()`. List any key parameters in `secret_params`.
2. Add the class to `REGISTRY` in `sources/__init__.py`.
3. Add a test in `tests/test_sources.py` using the mocked HTTP fixture.

Never rename an existing source's `name`, because stored data is partitioned by it.
