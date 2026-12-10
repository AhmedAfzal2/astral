# Cloud model cloud-20261205

Created 2026-12-05T07:52:09+00:00. Test period: 2026-01-01 00:00:00+00:00 to 2026-11-23 23:00:00+00:00 (51,927 dark hours), never seen during training.

Brier skill: 0 = no better than the usual rate for that site and month, 1 = perfect, below 0 = worse. AUC: 0.5 = guessing, 1 = perfect ranking.

## Sky class per hour (clear / thin high cloud / blocked)

| Forecast | Brier | Skill | AUC clear | AUC usable | Accuracy |
|---|---|---|---|---|---|
| LightGBM (calibrated) | 0.245 | 0.497 | 0.946 | 0.948 | 0.825 |
| LightGBM (before calibration) | 0.248 | 0.492 | 0.946 | 0.948 | 0.825 |
| Logistic regression | 0.271 | 0.445 | 0.938 | 0.935 | 0.814 |
| Vote of weather models | 0.335 | 0.313 | 0.898 | 0.884 | 0.765 |
| ecmwf_ifs025 as-is | 0.475 | 0.027 | 0.827 | 0.805 | 0.763 |
| Climatology (usual rate) | 0.488 | 0.000 | 0.732 | 0.793 | 0.633 |
| gfs_seamless as-is | 0.598 | -0.226 | 0.780 | 0.728 | 0.701 |
| icon_seamless as-is | 0.624 | -0.279 | 0.760 | 0.746 | 0.688 |
| gem_seamless as-is | 0.677 | -0.387 | 0.689 | 0.730 | 0.662 |

### By region (Brier skill)

| Region | rows | ecmwf_ifs025 as-is | gem_seamless as-is | gfs_seamless as-is | icon_seamless as-is | Vote of weather models | Logistic regression | LightGBM (before calibration) | LightGBM (calibrated) |
|---|---|---|---|---|---|---|---|---|---|
| pakistan | 47,449 | 0.033 | -0.369 | -0.215 | -0.282 | 0.322 | 0.445 | 0.494 | 0.500 |
| south_asia | 4,478 | -0.034 | -0.575 | -0.341 | -0.256 | 0.224 | 0.442 | 0.469 | 0.474 |

### By season (Brier skill)

| Season | rows | ecmwf_ifs025 as-is | gem_seamless as-is | gfs_seamless as-is | icon_seamless as-is | Vote of weather models | Logistic regression | LightGBM (before calibration) | LightGBM (calibrated) |
|---|---|---|---|---|---|---|---|---|---|
| autumn | 14,311 | 0.033 | -0.372 | -0.314 | -0.471 | 0.260 | 0.408 | 0.466 | 0.470 |
| spring | 14,147 | -0.040 | -0.392 | -0.209 | -0.316 | 0.291 | 0.441 | 0.490 | 0.493 |
| summer | 11,902 | -0.129 | -0.313 | -0.517 | -0.394 | 0.237 | 0.335 | 0.377 | 0.386 |
| winter | 11,567 | 0.258 | -0.470 | 0.128 | 0.068 | 0.468 | 0.593 | 0.633 | 0.639 |

## Usable 3-hour window

| Forecast | Brier | Skill | AUC | Mean predicted | Observed |
|---|---|---|---|---|---|
| Climatology (usual rate) | 0.188 | 0.000 | 0.789 | 0.513 | 0.569 |
| Hours multiplied together | 0.104 | 0.444 | 0.954 | 0.472 | 0.569 |
| LightGBM window model | 0.088 | 0.534 | 0.951 | 0.559 | 0.569 |

## Without ECMWF inputs

Dropped: ecmwf_ifs025. Skill 0.461 vs 0.497 with all models. Compare with hourly.overall.lightgbm. A large drop means part of the full model's skill comes from sharing ECMWF's view with the ERA5 labels.

## Leave one region out (trained without that region)

| Region | Vote of models | LightGBM |
|---|---|---|
| pakistan | 0.479 | 0.550 |
| south_asia | 0.280 | 0.425 |

## Inputs that matter most (mean |SHAP|)

1. `cloud_cover__mean` (1.056)
2. `obstructing__mean` (0.984)
3. `lat` (0.539)
4. `elevation_m` (0.514)
5. `cloud_cover__ecmwf_ifs025` (0.471)
6. `cloud_cover_high__mean` (0.411)
7. `relative_humidity_2m__gfs_seamless` (0.306)
8. `cloud_cover__gem_seamless` (0.294)
9. `cloud_cover_high__ecmwf_ifs025` (0.290)
10. `doy_sin` (0.272)

## Known limitations

- Labels are ERA5 reanalysis, itself a model made by ECMWF: inputs from ECMWF look better than they are (see the without-ECMWF ablation).
- Archived forecasts are short-lead (first hours of each run); day-ahead forecasts are less accurate than these scores suggest until training uses Previous Runs data.
- ERA5 cells are ~25 km: local mountain and valley cloud is smoothed out.
- Only cloud is learned. Moon, darkness, seeing, transparency and dew are rated separately and are not part of these probabilities.
