# Astral weather dataset

Turns raw weather data into one common format and builds the training table for the cloud
model. It reuses the logger's site list, HTTP client and model list (`services/weather-logger`),
so both services always agree on site ids and models.

```
                        ┌──────────────────────────────┐
 Open-Meteo archive ───►│ download-archive             │──► data/archive/forecast/  (features)
 ERA5 reanalysis    ───►│  (resumable, monthly chunks) │──► data/archive/label/     (labels)
                        └──────────────────────────────┘
                                       │
                                       ▼
                        build-dataset ──► data/datasets/cloud_v0.parquet (+ manifest.json)

 weather-data branch ──► normalize-logs ──► data/normalized/<source>.parquet
```

## The common format (`schema.py`)

One row = one provider/model's value for one site at one UTC hour.

| Column | Meaning |
|---|---|
| `site_id`, `time` | Site (from `locations.json`) and forecast valid time, UTC |
| `provider`, `model` | e.g. `open_meteo` / `ecmwf_ifs025`, `seven_timer` / `gfs_7timer` |
| `issued_at`, `fetched_at`, `lead_hours` | Model run time (when known), fetch time, hours ahead |
| values | `cloud_cover` (+ low/mid/high) %, `relative_humidity_2m` %, `dew_point_2m` °C, `temperature_2m` °C, `visibility` m, `wind_speed_10m` km/h, `precipitation` mm, `aerosol_optical_depth`, `dust`/`pm2_5`/`pm10` µg/m³, `seeing_arcsec`, `transparency_mag` |

Converters live in `normalize/`, one per provider. 7Timer's coded indices are converted to the
midpoint of each code's documented range, and meteoblue's wind is converted to km/h using the
units in its own response.

## Setup

Requires Python 3.11+. Uses its own virtual environment, separate from the logger's.

```powershell
cd services\weather-dataset
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt     # installs ../weather-logger from the local folder, then this
pytest
```

## Usage

```powershell
python -m weather_dataset download-archive --tags pakistan   # start with Pakistan (~1/3 of quota)
python -m weather_dataset download-archive                   # all 41 sites; re-run to resume
python -m weather_dataset status                             # what's downloaded
python -m weather_dataset build-dataset                      # -> data/datasets/cloud_v0.parquet
python -m weather_dataset normalize-logs --logs <path to weather-data checkout>
```

Defaults: archive from 2024-03-01 (when all four models exist) to a few days ago (ERA5 lags
~5 days). An hour counts as "clear" when ERA5 cloud cover is under 20%, and only hours with
the sun below -12° are kept. Both are options of `build-dataset`.

**Quota:** the free Open-Meteo tier allows under 10,000 weighted calls a day. The full 41-site
download needs roughly one day's worth. If the limit is hit, the command stops cleanly; run it
again later and it skips every month already saved.

## Known limitations (state these in the report)

- **Short-lead features.** The Historical Forecast API stitches each model run's first hours,
  so archived forecasts are a few hours ahead, not the 12–36 h a user typically checks.
  The logger's data (true lead times) fixes this in the next model version.
- **ERA5 labels are model-based.** ERA5 is produced with ECMWF's model, so the ECMWF features
  will look better than they really are. Validate against satellite and airport observations.
- **Grid scale.** ERA5 cells are ~25 km; local mountain cloud is smoothed out.
