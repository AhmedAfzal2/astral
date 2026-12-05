# Astral weather model

Trains the cloud part of the Weather Module and proves it works. For every dark hour it
predicts three probabilities, plus one for the stretch that follows:

| Output | Meaning |
|---|---|
| `p_clear` | low + mid cloud < 20% **and** high cloud < 20% (best case) |
| `p_thin_high` | low + mid < 20%, high ≥ 20%: imageable but dimmer |
| `p_blocked` | low + mid ≥ 20%: not usable |
| `p_window` | this hour **and the next 2** are all usable (clear or thin-high) |

The window is predicted by its own model. Neighbouring hours are strongly linked, so
multiplying three hourly chances would badly underestimate a clear stretch. The report
measures exactly that.

Moon, darkness, seeing, transparency and dew are **not** learned here. The weather API rates
them separately, so a "70% clear" never hides a full Moon.

```
weather-dataset: cloud_v0.parquet ──► labels ──► split by date ──► baselines
                                                     │              (climatology, each
                                                     ▼               weather model as-is,
                                     logistic regression, LightGBM   vote of models)
                                     isotonic calibration (validation set)
                                                     │
                                                     ▼
            models/<version>/  model + model card + metrics.json + report.md + charts
```

## Setup

Requires Python 3.11+. Uses its own virtual environment (like the other services).

```powershell
cd services\weather-model
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt    # installs ../weather-logger and ../weather-dataset too
pytest
```

## Usage

Build the dataset first (`python -m weather_dataset build-dataset` in `services/weather-dataset`).

```powershell
python -m weather_model train                # -> models\cloud-<today>\
python -m weather_model train --loro         # + leave-one-region-out (a "new country" test)
python -m weather_model show models\cloud-20261204
```

Defaults: train before 2025-07-01, validate 2025-07-01 to 2025-12-31, test from 2026-01-01.
Change them with `--val-start` / `--test-start`. The test period is never used for training,
early stopping or calibration.

Output folder:

| File | What it is |
|---|---|
| `model_card.json` | version, inputs, label rule, data used, test scores, limitations |
| `hourly.lgb.txt`, `window.lgb.txt` | the two LightGBM models (plain text) |
| `calibration.json` | isotonic calibration maps |
| `metrics.json` | every score: baselines, regions, seasons, ablation, reliability |
| `report.md`, `figures/*.png` | the same, readable; charts for the defense slides |
| `test_predictions.parquet` | per-hour test predictions (for METAR/satellite checks later) |

No pickle files are written. Loading a pickle can run code, and text files show up readably in a diff.

## How it is evaluated

- **Brier score** (lower is better) and **skill vs climatology** (the usual clear rate for that
  site and month): 0 = no better than the usual rate, 1 = perfect.
- **AUC** for "clear" and "usable": how well it ranks good nights above bad ones.
- **Reliability diagram**: when it says 70%, does it happen about 70% of the time?
- **By region and by season** (seasons flipped south of the equator).
- **Without ECMWF**: the labels (ERA5) are made by ECMWF, so ECMWF inputs look better than
  they really are. The model is retrained without them to show how big that effect is.
- **Leave one region out** (`--loro`): train without, for example, Pakistan, then test on it.
  This checks the model works in places it has never seen.

## Design choices

- `lon` and `hour_utc` are not inputs. Together they identify each of the 41 sites, so
  the model could memorise sites instead of learning weather. Latitude, elevation and
  local solar time are kept.
- Features come from `weather_dataset.dataset.build_features`, and the live API calls the
  same function. Training and serving cannot drift apart.
- All settings are in `config.py`. There are no magic numbers in the pipeline.

## Known limitations

- ERA5 labels are themselves a model (see the ECMWF ablation). The next step is an independent
  check against METAR airport reports and EUMETSAT satellite cloud masks.
- Archived forecasts are short-lead. Day-ahead skill will be lower until training uses
  the Previous Runs API (planned).
- ERA5 cells are ~25 km, so valley fog and mountain cap clouds are smoothed out.
