"""Command-line entry point.

    python -m weather_dataset download-archive --tags pakistan      # features + labels
    python -m weather_dataset download-archive --kind label --start 2024-03-01
    python -m weather_dataset status
    python -m weather_dataset build-dataset
    python -m weather_dataset normalize-logs --logs ..\\..\\..\\astral-weather-data

Sites come from the logger's locations.json, so both services always agree on site ids.
Exit codes: 0 = ok, 1 = finished with failures or a rate limit (re-run to resume), 2 = bad input.
"""

from __future__ import annotations

import argparse
import logging
import os
import sys
from datetime import date
from pathlib import Path

from weather_logger.config import ConfigError, load_site_config
from weather_logger.http import HttpClient

from weather_dataset.archive import DEFAULT_START, KINDS, default_end, download
from weather_dataset.dataset import BuildConfig, build_from_archive
from weather_dataset.logs import normalize_logs, write_normalized

EXIT_OK, EXIT_PARTIAL, EXIT_INPUT = 0, 1, 2
DEFAULTS = BuildConfig()
SERVICE_ROOT = Path(__file__).resolve().parents[2]


def _default_data_dir() -> Path:
    env = os.getenv("WEATHER_DATASET_DATA_DIR")
    if env:
        return Path(env)
    root = SERVICE_ROOT if (SERVICE_ROOT / "pyproject.toml").is_file() else Path.cwd()
    return root / "data"


def _csv(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


def build_parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("-v", "--verbose", action="store_true", default=argparse.SUPPRESS)
    common.add_argument("--data-dir", type=Path, default=argparse.SUPPRESS,
                        help="where archives/datasets live (default: ./data in this service)")

    parser = argparse.ArgumentParser(prog="weather-dataset", parents=[common],
                                     description=__doc__.split("\n")[0])
    sub = parser.add_subparsers(dest="command", required=True)

    dl = sub.add_parser("download-archive", parents=[common],
                        help="download archived forecasts and/or ERA5 labels")
    dl.add_argument("--kind", choices=["forecast", "label", "both"], default="both")
    dl.add_argument("--start", type=date.fromisoformat, default=DEFAULT_START)
    dl.add_argument("--end", type=date.fromisoformat, default=None,
                    help="default: a few days ago (ERA5 delay)")
    dl.add_argument("--sites", type=_csv, help="comma-separated site ids")
    dl.add_argument("--tags", type=_csv, help="only sites with any of these tags")

    sub.add_parser("status", parents=[common], help="show what has been downloaded")

    bd = sub.add_parser("build-dataset", parents=[common], help="build the training table")
    bd.add_argument("--clear-threshold", type=float, default=DEFAULTS.clear_threshold_pct,
                    help="cloud %% below which an hour counts as clear")
    bd.add_argument("--dark-sun-alt", type=float, default=DEFAULTS.dark_sun_alt_deg,
                    help="keep hours with the sun below this altitude (deg)")

    nl = sub.add_parser("normalize-logs", parents=[common],
                        help="convert logger files (weather-data branch) to the common format")
    nl.add_argument("--logs", type=Path, required=True, help="folder containing the raw/ logs")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if getattr(args, "verbose", False) else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
    )
    for noisy in ("httpx", "httpcore"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    data_dir: Path = getattr(args, "data_dir", None) or _default_data_dir()

    try:
        handler = {
            "download-archive": _cmd_download,
            "status": _cmd_status,
            "build-dataset": _cmd_build,
            "normalize-logs": _cmd_normalize_logs,
        }[args.command]
        return handler(args, data_dir)
    except (ConfigError, FileNotFoundError, ValueError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return EXIT_INPUT


def _select_sites(ids: list[str] | None, tags: list[str] | None):
    sites = load_site_config().locations
    if ids:
        unknown = set(ids) - {s.id for s in sites}
        if unknown:
            raise ConfigError(f"Unknown site id(s): {sorted(unknown)}")
        sites = [s for s in sites if s.id in set(ids)]
    if tags:
        sites = [s for s in sites if set(tags) & set(s.tags)]
    if not sites:
        raise ConfigError("No sites selected")
    return sites


def _cmd_download(args: argparse.Namespace, data_dir: Path) -> int:
    sites = _select_sites(args.sites, args.tags)
    end = args.end or default_end()
    kinds = ["forecast", "label"] if args.kind == "both" else [args.kind]
    print(f"Downloading {', '.join(kinds)} for {len(sites)} sites, {args.start} to {end}")

    exit_code = EXIT_OK
    with HttpClient(timeout_s=60, max_retries=3) as http:
        for name in kinds:
            s = download(KINDS[name], sites, args.start, end, data_dir, http)
            print(f"  {name:<9} fetched={s.fetched} already_had={s.skipped} failed={len(s.failed)}")
            if s.failed:
                more = " ..." if len(s.failed) > 10 else ""
                print(f"    failed: {', '.join(s.failed[:10])}{more}")
                exit_code = EXIT_PARTIAL
            if s.rate_limited:
                print("  Rate limit reached. Run the same command again later to continue.")
                return EXIT_PARTIAL
    return exit_code


def _cmd_status(args: argparse.Namespace, data_dir: Path) -> int:
    print(f"Data folder: {data_dir}")
    for name in KINDS:
        base = data_dir / "archive" / name
        files = list(base.glob("site=*/*.parquet"))
        sites = {f.parent.name for f in files}
        months = sorted({f.name.split(".")[0] for f in files})
        span = f"{months[0]} .. {months[-1]}" if months else "-"
        print(f"  {name:<9} {len(files):>5} files  {len(sites):>3} sites  months {span}")
    for path in sorted((data_dir / "datasets").glob("*.parquet")):
        print(f"  dataset   {path.name}  ({path.stat().st_size / 1e6:.1f} MB)")
    return EXIT_OK


def _cmd_build(args: argparse.Namespace, data_dir: Path) -> int:
    config = BuildConfig(clear_threshold_pct=args.clear_threshold,
                         dark_sun_alt_deg=args.dark_sun_alt)
    path, m = build_from_archive(data_dir, load_site_config().locations, config)
    print(f"Wrote {path}")
    print(f"  {m.rows:,} dark hours, {m.sites} sites, {m.time_start[:10]} .. {m.time_end[:10]}")
    print(f"  clear rate {m.clear_rate:.1%} (cloud < {config.clear_threshold_pct:g}%)")
    print(f"  {len(m.feature_columns)} feature columns; manifest next to the file")
    return EXIT_OK


def _cmd_normalize_logs(args: argparse.Namespace, data_dir: Path) -> int:
    frames = normalize_logs(args.logs)
    for path in write_normalized(frames, data_dir):
        print(f"Wrote {path} ({len(frames[path.stem]):,} rows)")
    return EXIT_OK
