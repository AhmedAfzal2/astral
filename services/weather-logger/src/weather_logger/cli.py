"""Command-line entry point.

    python -m weather_logger run                     # all sources, all sites
    python -m weather_logger run --sources seven_timer_astro --locations islamabad,deosai
    python -m weather_logger run --tags pakistan     # only sites with this tag
    python -m weather_logger run --dry-run -v        # fetch but don't write
    python -m weather_logger list-sources
    python -m weather_logger list-locations [--tags observatory]

Exit codes: 0 = at least one fetch succeeded (or nothing to do), 1 = every fetch failed,
2 = configuration error.
"""

from __future__ import annotations

import argparse
import logging
import sys
from dataclasses import replace

from weather_logger.config import ConfigError, SiteConfig, load_settings, load_site_config
from weather_logger.http import HttpClient
from weather_logger.models import RunSummary
from weather_logger.runner import run_once
from weather_logger.sources import REGISTRY, build_sources
from weather_logger.storage import LocalJsonlStore

EXIT_OK, EXIT_ALL_FAILED, EXIT_CONFIG = 0, 1, 2


def _csv(value: str) -> list[str]:
    return [v.strip() for v in value.split(",") if v.strip()]


def build_parser() -> argparse.ArgumentParser:
    # Shared options, so `-v` works before or after the subcommand.
    # SUPPRESS = only set if actually typed, so neither position overwrites the other.
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument(
        "-v", "--verbose", action="store_true", default=argparse.SUPPRESS, help="debug logging"
    )

    parser = argparse.ArgumentParser(
        prog="weather-logger", description=__doc__.split("\n")[0], parents=[common]
    )
    sub = parser.add_subparsers(dest="command", required=True)

    run = sub.add_parser("run", parents=[common], help="fetch forecasts and store them")
    run.add_argument("--sources", type=_csv, help="comma-separated source names (default: all)")
    run.add_argument("--locations", type=_csv, help="comma-separated site ids (default: all)")
    run.add_argument("--tags", type=_csv, help="only sites having any of these tags")
    run.add_argument("--data-dir", help="output directory (overrides WEATHER_LOGGER_DATA_DIR)")
    run.add_argument("--locations-file", help="custom locations JSON")
    run.add_argument("--dry-run", action="store_true", help="fetch but do not write files")

    sub.add_parser("list-sources", parents=[common], help="show registered sources")
    lst = sub.add_parser("list-locations", parents=[common], help="show configured sites")
    lst.add_argument("--tags", type=_csv, help="only sites having any of these tags")
    lst.add_argument("--locations-file", help="custom locations JSON")
    return parser


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    logging.basicConfig(
        level=logging.DEBUG if getattr(args, "verbose", False) else logging.INFO,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
    )
    logging.getLogger("httpx").setLevel(logging.WARNING)  # httpx logs full URLs incl. keys
    logging.getLogger("httpcore").setLevel(logging.WARNING)

    try:
        if args.command == "list-sources":
            for name in REGISTRY:
                print(name)
            return EXIT_OK
        if args.command == "list-locations":
            return _cmd_list_locations(args)
        return _cmd_run(args)
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return EXIT_CONFIG


def _select_sites(sites: SiteConfig, ids: list[str] | None, tags: list[str] | None) -> SiteConfig:
    """Narrow the site list by --locations and/or --tags (filters per source still apply)."""
    locations = sites.locations
    if ids:
        unknown = set(ids) - {loc.id for loc in locations}
        if unknown:
            raise ConfigError(f"Unknown location id(s): {sorted(unknown)}")
        locations = [loc for loc in locations if loc.id in set(ids)]
    if tags:
        locations = [loc for loc in locations if set(tags) & set(loc.tags)]
        if not locations:
            raise ConfigError(f"No sites have any of the tags {tags}")
    return replace(sites, locations=locations)


def _cmd_list_locations(args: argparse.Namespace) -> int:
    settings = load_settings(locations_file=args.locations_file)
    sites = _select_sites(load_site_config(settings.locations_file), None, args.tags)
    for loc in sites.locations:
        print(f"{loc.id:<20} {loc.lat:>7.2f} {loc.lon:>8.2f}  {loc.name:<28} {','.join(loc.tags)}")
    print(f"\n{len(sites.locations)} sites")
    for source, tags in sites.source_filters.items():
        n = len(sites.locations_for(source))
        print(f"  {source} limited to tags {sorted(tags)} -> {n} sites")
    return EXIT_OK


def _cmd_run(args: argparse.Namespace) -> int:
    settings = load_settings(data_dir=args.data_dir, locations_file=args.locations_file)
    sites = _select_sites(load_site_config(settings.locations_file), args.locations, args.tags)

    with HttpClient(timeout_s=settings.http_timeout_s, max_retries=settings.max_retries) as http:
        sources = build_sources(args.sources, http, settings)
        store = None if args.dry_run else LocalJsonlStore(settings.data_dir)
        summary = run_once(sources, sites, store, request_delay_s=settings.request_delay_s)

    _print_summary(summary)
    attempted = summary.total_ok + summary.total_error
    return EXIT_ALL_FAILED if attempted and summary.total_ok == 0 else EXIT_OK


def _print_summary(summary: RunSummary) -> None:
    print(f"\nRun {summary.run_id}")
    for name, s in summary.sources.items():
        if s.skipped_reason:
            print(f"  {name:<24} skipped ({s.skipped_reason})")
        else:
            print(f"  {name:<24} ok={s.ok:<3} failed={s.error:<3} -> {s.output or '(dry run)'}")