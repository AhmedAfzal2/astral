"""Command-line entry point.

    python -m weather_model train                       # uses weather-dataset's cloud_v0
    python -m weather_model train --loro                # + leave-one-region-out (slower)
    python -m weather_model train --val-start 2025-07-01 --test-start 2026-01-01
    python -m weather_model show models/cloud-20261204

Exit codes: 0 = ok, 2 = bad input (missing dataset, dates outside the data, ...).
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from dataclasses import replace
from datetime import UTC, date, datetime
from pathlib import Path

import pandas as pd

from weather_model.artifact import ArtifactError, CloudModel, write_json
from weather_model.config import LabelConfig, SplitConfig, TrainConfig
from weather_model.report import write_figures, write_markdown
from weather_model.train import train_and_evaluate

EXIT_OK, EXIT_INPUT = 0, 2
SERVICE_ROOT = Path(__file__).resolve().parents[2]
DEFAULTS = TrainConfig()


def _default_dataset() -> Path:
    data = os.getenv("WEATHER_DATASET_DATA_DIR")
    base = Path(data) if data else SERVICE_ROOT.parent / "weather-dataset" / "data"
    return base / "datasets" / "cloud_v0.parquet"


def _default_out() -> Path:
    return Path(os.getenv("WEATHER_MODEL_DIR") or SERVICE_ROOT / "models")


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="weather-model", description=__doc__.split("\n")[0])
    parser.add_argument("-v", "--verbose", action="store_true")
    sub = parser.add_subparsers(dest="command", required=True)

    tr = sub.add_parser("train", help="train, evaluate and package the cloud model")
    tr.add_argument("--dataset", type=Path, default=None,
                    help="training table (default: weather-dataset's cloud_v0.parquet)")
    tr.add_argument("--out", type=Path, default=None, help="folder for model versions")
    tr.add_argument("--version", default=None, help="default: cloud-<today>")
    tr.add_argument("--val-start", type=date.fromisoformat, default=DEFAULTS.split.val_start)
    tr.add_argument("--test-start", type=date.fromisoformat, default=DEFAULTS.split.test_start)
    tr.add_argument("--window-hours", type=int, default=DEFAULTS.labels.window_hours)
    tr.add_argument("--no-ablation", action="store_true", help="skip the without-ECMWF run")
    tr.add_argument("--loro", action="store_true", help="add leave-one-region-out tests")

    sh = sub.add_parser("show", help="print a trained model's test summary")
    sh.add_argument("model_dir", type=Path)
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if args.verbose else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
    )
    try:
        return _cmd_train(args) if args.command == "train" else _cmd_show(args)
    except (FileNotFoundError, ValueError, ArtifactError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return EXIT_INPUT


def _cmd_train(args: argparse.Namespace) -> int:
    dataset_path = args.dataset or _default_dataset()
    if not dataset_path.is_file():
        raise FileNotFoundError(
            f"No dataset at {dataset_path}. Run `python -m weather_dataset build-dataset` "
            "first, or pass --dataset."
        )
    config = replace(
        DEFAULTS,
        labels=LabelConfig(window_hours=args.window_hours),
        split=SplitConfig(val_start=args.val_start, test_start=args.test_start),
    )
    version = args.version or f"cloud-{datetime.now(UTC):%Y%m%d}"
    out_dir = (args.out or _default_out()) / version

    dataset = pd.read_parquet(dataset_path)
    manifest = dataset_path.with_suffix(".manifest.json")
    info = {"path": dataset_path.name, "rows": len(dataset)}
    if manifest.is_file():
        info["manifest"] = json.loads(manifest.read_text(encoding="utf-8"))
        info["manifest"].pop("feature_columns", None)  # already listed under features

    print(f"Training {version} on {len(dataset):,} rows from {dataset_path}")
    result = train_and_evaluate(
        dataset, config, version=version, ablation=not args.no_ablation,
        leave_one_region_out=args.loro, dataset_info=info,
    )
    result.model.save(out_dir)
    write_json(out_dir / "metrics.json", result.metrics)
    result.test_predictions.to_parquet(out_dir / "test_predictions.parquet", index=False)
    write_markdown(result.metrics, result.model.card, out_dir / "report.md")
    figures = write_figures(result.metrics, out_dir / "figures")

    print(f"\nSaved {out_dir}")
    _print_summary(result.model.card)
    print(f"  report: {out_dir / 'report.md'}" + (f" (+{len(figures)} charts)" if figures else ""))
    return EXIT_OK


def _cmd_show(args: argparse.Namespace) -> int:
    model = CloudModel.load(args.model_dir)
    print(f"{model.card['name']} {model.version} (created {model.card['created_at']})")
    _print_summary(model.card)
    return EXIT_OK


def _print_summary(card: dict) -> None:
    def f(x):
        return "  -  " if x is None else f"{x:5.3f}"

    print("  test period scores   brier  skill  auc_clear  auc_usable")
    for name, s in card["test_summary"].items():
        if name == "window":
            continue
        print(f"  {name:<20} {f(s['brier'])}  {f(s['brier_skill'])}  {f(s['auc_clear'])}"
              f"      {f(s['auc_usable'])}")
    w = card["test_summary"]["window"]
    print(f"  usable window        {f(w['brier'])}  {f(w['brier_skill'])}  auc {f(w['auc'])}")
