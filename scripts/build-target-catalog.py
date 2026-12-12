"""Build assets/catalogs/targets.json: the deep-sky targets the app can suggest and search.

Source: OpenNGC (https://github.com/mattiaverga/OpenNGC), CC-BY-SA 4.0, pinned to one
commit so the output never changes by surprise. Planets and the Moon are NOT in this file:
the app computes them live because they move.

Kept: every Messier object, plus the NGC/IC/addendum objects an astrophotographer is
likely to want (bright or large enough, or with a well-known name), plus a few big
targets that are in no NGC-style list (Milky Way core, Barnard's Loop).

Run from the repo root (Python 3.11+, no extra packages):
    python scripts/build-target-catalog.py
"""

from __future__ import annotations

import csv
import io
import json
import re
import urllib.request
from pathlib import Path

OPENNGC_COMMIT = "be3cd6c5498806a2fbb2f7e0452ef802dbb02be0"
BASE = f"https://raw.githubusercontent.com/mattiaverga/OpenNGC/{OPENNGC_COMMIT}/database_files/"
OUT = Path(__file__).resolve().parent.parent / "assets" / "catalogs" / "targets.json"

# OpenNGC type -> (kind shown in the app, group used for filter chips)
TYPES = {
    "G": ("galaxy", "galaxy"), "GPair": ("galaxy pair", "galaxy"),
    "GTrpl": ("galaxy triplet", "galaxy"), "GGroup": ("galaxy group", "galaxy"),
    "PN": ("planetary nebula", "nebula"), "HII": ("emission nebula", "nebula"),
    "EmN": ("emission nebula", "nebula"), "Neb": ("nebula", "nebula"),
    "RfN": ("reflection nebula", "nebula"), "SNR": ("supernova remnant", "nebula"),
    "Cl+N": ("cluster with nebula", "nebula"), "DrkN": ("dark nebula", "nebula"),
    "OCl": ("open cluster", "cluster"), "GCl": ("globular cluster", "cluster"),
    "*Ass": ("star cluster", "cluster"), "**": ("double star", "cluster"),
    "Other": ("asterism", "cluster"),  # only kept when it is a Messier object (M73)
}

# Popular names OpenNGC leaves out, keyed by OpenNGC name: (display name or None, extra aliases)
OVERRIDES = {
    "IC1805": ("Heart Nebula", []),
    "IC1848": ("Soul Nebula", []),
    "IC1396": ("Elephant's Trunk Nebula", []),
    "NGC7380": ("Wizard Nebula", []),
    "IC0410": ("Tadpoles Nebula", []),
    "IC0443": ("Jellyfish Nebula", []),
    "IC4604": ("Rho Ophiuchi Nebula", []),
    "NGC2264": (None, ["Cone Nebula"]),
    "ESO056-115": ("Large Magellanic Cloud", ["LMC"]),
    "IC0434": ("Horsehead region", []),
    "NGC0292": (None, ["SMC"]),
    "M040": ("Winnecke 4", []),
}

# Hand-added targets that no NGC-style catalogue lists. RA/Dec J2000 degrees, size arcmin.
EXTRA = [
    {"id": "MW-CORE", "name": "Milky Way core", "aliases": ["Galactic Centre", "Sagittarius A*"],
     "kind": "milky way", "group": "milkyway", "con": "Sgr", "ra": 266.417, "dec": -29.008,
     "mag": None, "size": [1800, 600], "sb": None},
    {"id": "SH2-276", "name": "Barnard's Loop", "aliases": ["Sh2-276"],
     "kind": "emission nebula", "group": "nebula", "con": "Ori", "ra": 82.75, "dec": -3.97,
     "mag": None, "size": [600, 300], "sb": None},
]


def fetch(name: str) -> list[dict[str, str]]:
    with urllib.request.urlopen(BASE + name, timeout=60) as resp:
        text = resp.read().decode("utf-8")
    return list(csv.DictReader(io.StringIO(text), delimiter=";"))


def hms(value: str) -> float:
    h, m, s = (float(x) for x in value.split(":"))
    return 15 * (h + m / 60 + s / 3600)


def dms(value: str) -> float:
    sign = -1 if value.strip().startswith("-") else 1
    d, m, s = (float(x) for x in value.strip().lstrip("+-").split(":"))
    return sign * (d + m / 60 + s / 3600)


def num(value: str) -> float | None:
    try:
        return float(value)
    except ValueError:
        return None


def pretty(designation: str) -> str:
    """NGC0224 -> NGC 224, IC0434 -> IC 434, Mel022 -> Mel 22."""
    m = re.match(r"^([A-Za-z]+)0*(\d+.*)$", designation)
    return f"{m.group(1)} {m.group(2)}" if m else designation


def keep(row: dict[str, str], kind_group: tuple[str, str]) -> bool:
    if row["M"]:
        return True
    group = kind_group[1]
    mag = num(row["V-Mag"]) or num(row["B-Mag"])
    size = num(row["MajAx"]) or 0
    named = bool(row["Common names"])
    t = row["Type"]
    if group == "galaxy":
        return (mag is not None and mag <= 10.0) or (named and mag is not None and mag <= 11.5)
    if t == "PN":
        return (mag is not None and mag <= 11.0) or (named and size >= 0.5)
    if group == "nebula":
        return size >= 10 or named or (mag is not None and mag <= 8)
    if t == "GCl":
        return mag is not None and mag <= 8.0
    if group == "cluster":
        return (mag is not None and mag <= 6.0 and size >= 10) or named
    return False


def convert(row: dict[str, str]) -> dict | None:
    kg = TYPES.get(row["Type"])
    if kg is None or not keep(row, kg) or (row["Type"] == "Other" and not row["M"]):
        return None
    commons = sorted((c.strip() for c in row["Common names"].split(",") if c.strip()), key=len)
    better_name, extra = OVERRIDES.get(row["Name"], (None, []))
    if better_name:
        commons = [better_name, *commons]
    designation = pretty(row["Name"])
    messier = f"M{int(row['M'])}" if row["M"] else None
    caldwell = next((f"C{int(x[2:])}" for x in row["Identifiers"].split(",") if re.match(r"^C \d+$", x)), None)
    ident = messier or designation
    name = commons[0] if commons else ident
    aliases = [a for a in [designation, caldwell, *commons[1:], *extra] if a and a not in (ident, name)
               and a.replace(" ", "") != ident.replace(" ", "")]
    major, minor = num(row["MajAx"]), num(row["MinAx"])
    mag = num(row["V-Mag"]) or num(row["B-Mag"])
    return {
        "id": ident.replace(" ", ""),
        "name": name,
        "aliases": aliases,
        "kind": kg[0],
        "group": kg[1],
        "con": row["Const"],
        "ra": round(hms(row["RA"]), 4),
        "dec": round(dms(row["Dec"]), 4),
        "mag": round(mag, 1) if mag is not None else None,
        "size": [round(major, 1), round(minor or major, 1)] if major else None,
        "sb": num(row["SurfBr"]),
    }


def main() -> None:
    rows = [r for r in fetch("NGC.csv") + fetch("addendum.csv") if r["Type"] not in ("Dup", "NonEx")]
    targets = [t for t in (convert(r) for r in rows) if t] + EXTRA
    # Messier first (in number order), then the rest by brightness.
    def order(t: dict) -> tuple:
        m = re.match(r"^M(\d+)$", t["id"])
        return (0, int(m.group(1)), 0) if m else (1, 0, t["mag"] if t["mag"] is not None else 99)
    targets.sort(key=order)
    seen: set[str] = set()
    unique = [t for t in targets if not (t["id"] in seen or seen.add(t["id"]))]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "source": f"OpenNGC {OPENNGC_COMMIT[:7]} (CC-BY-SA 4.0) + Astral additions",
        "count": len(unique),
        "targets": unique,
    }
    OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    groups: dict[str, int] = {}
    for t in unique:
        groups[t["group"]] = groups.get(t["group"], 0) + 1
    print(f"Wrote {len(unique)} targets to {OUT} ({groups})")


if __name__ == "__main__":
    main()
